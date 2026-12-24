"""Checks of ZIP-based documents. Runs in a child process.

Every entry is inflated and counted, because sizes declared in the archive are
under the control of whoever made it.
"""

import stat
import struct
import tempfile
import zipfile
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from app.errors import ToolError
from app.filetypes import OOXML, FileType

_CHUNK = 64 * 1024
_NESTED = (b"PK\x03\x04", b"PK\x05\x06", b"Rar!\x1a\x07", b"7z\xbc\xaf\x27\x1c", b"\x1f\x8b\x08",
           b"BZh", b"\xfd7zXZ\x00", b"\x28\xb5\x2f\xfd")  # fmt: skip
_LOCAL_HEADER = struct.Struct("<4s5H3L2H")


@dataclass(frozen=True)
class ArchiveLimits:
    max_entries: int = 2000
    max_inflated_bytes: int = 100 * 1024 * 1024


def _corrupt(reason: str) -> ToolError:
    return ToolError("corrupt-file", {"reason": reason})


def _is_unsafe(info: zipfile.ZipInfo) -> bool:
    name = info.orig_filename
    return (
        not name
        or name.startswith("/")
        or "\\" in name
        or ":" in name
        or "\0" in name
        or ".." in name.split("/")
        or stat.S_ISLNK(info.external_attr >> 16)
    )


class _Budget:
    """What a document may still use, together with the documents inside it."""

    def __init__(self, limits: ArchiveLimits) -> None:
        self._limits = limits
        self.entries = limits.max_entries
        self.bytes = limits.max_inflated_bytes

    def take_entries(self, count: int) -> None:
        self.entries -= count
        if self.entries < 0:
            raise ToolError("archive-too-large", {"maxEntries": self._limits.max_entries})

    def take_bytes(self, count: int) -> None:
        self.bytes -= count
        if self.bytes < 0:
            raise ToolError(
                "archive-too-large", {"maxInflatedBytes": self._limits.max_inflated_bytes}
            )


def check_archive(path: Path, limits: ArchiveLimits, expected: FileType) -> None:
    with path.open("rb") as stream:
        _check(stream, _Budget(limits), expected, embedded=False)


def _embedded_type(name: str, outer: FileType) -> FileType | None:
    """The type of a document that Office stores inside another, for example the
    workbook behind a chart."""
    folder, _, file = name.rpartition("/")
    if folder != f"{outer.folder}/embeddings":
        return None
    return next((item for item in OOXML if file.lower().endswith(item.extension)), None)


def _check(stream: BinaryIO, budget: _Budget, expected: FileType, *, embedded: bool) -> None:
    try:
        with zipfile.ZipFile(stream) as archive:
            entries = archive.infolist()
            budget.take_entries(len(entries))
            if any(_is_unsafe(info) for info in entries):
                raise _corrupt("unsafe-path")
            names = [info.orig_filename for info in entries]
            if len(set(names)) != len(names):
                raise _corrupt("duplicate-entry")
            for info in entries:
                inner = None if embedded else _embedded_type(info.orig_filename, expected)
                if inner is None:
                    if _inflate(stream, info, budget).startswith(_NESTED):
                        raise _corrupt("nested-archive")
                    continue
                with tempfile.TemporaryFile() as copy:
                    if not _inflate(stream, info, budget, copy).startswith(_NESTED):
                        continue
                    copy.seek(0)
                    _check(copy, budget, inner, embedded=True)
            if not set(expected.required_parts) <= set(names):
                raise _corrupt("nested-archive") if embedded else ToolError("type-mismatch")
    except (zipfile.BadZipFile, zlib.error, struct.error, EOFError, ValueError) as error:
        raise ToolError("corrupt-file") from error


def _inflate(
    stream: BinaryIO, info: zipfile.ZipInfo, budget: _Budget, copy: BinaryIO | None = None
) -> bytes:
    """Inflate one entry until its data really ends and return the first bytes."""
    if info.flag_bits & 0x1:
        raise ToolError("unsupported-type", {"reason": "encrypted-archive"})
    stream.seek(info.header_offset)
    header = _LOCAL_HEADER.unpack(stream.read(_LOCAL_HEADER.size))
    if header[0] != b"PK\x03\x04" or header[3] != info.compress_type:
        raise _corrupt("header-mismatch")
    encoding = "utf-8" if header[2] & 0x800 else "cp437"
    if stream.read(header[9]).decode(encoding) != info.orig_filename:
        raise _corrupt("header-mismatch")
    stream.seek(header[10], 1)

    size = 0
    head = b""
    for output in _blocks(stream, info):
        head = head or output[:8]
        size += len(output)
        budget.take_bytes(len(output))
        if copy is not None:
            copy.write(output)
    if size != info.file_size:
        raise _corrupt("size-mismatch")
    return head


def _blocks(stream: BinaryIO, info: zipfile.ZipInfo) -> Iterator[bytes]:
    if info.compress_type == zipfile.ZIP_STORED:
        left = info.compress_size
        while left > 0:
            data = stream.read(min(_CHUNK, left))
            if not data:
                raise _corrupt("truncated")
            left -= len(data)
            yield data
    elif info.compress_type == zipfile.ZIP_DEFLATED:
        inflater = zlib.decompressobj(-zlib.MAX_WBITS)
        while not inflater.eof:
            data = inflater.unconsumed_tail or stream.read(_CHUNK)
            if not data:
                raise _corrupt("truncated")
            yield inflater.decompress(data, _CHUNK)
    else:
        raise _corrupt("unsupported-compression")
