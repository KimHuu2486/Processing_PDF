"""Checks of ZIP-based documents. Runs in a child process.

Every entry is inflated and counted, because sizes declared in the archive are
under the control of whoever made it.
"""

import stat
import struct
import zipfile
import zlib
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from app.errors import ToolError
from app.filetypes import FileType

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


def check_archive(path: Path, limits: ArchiveLimits, expected: FileType) -> None:
    try:
        with path.open("rb") as stream, zipfile.ZipFile(stream) as archive:
            entries = archive.infolist()
            if len(entries) > limits.max_entries:
                raise ToolError("archive-too-large", {"maxEntries": limits.max_entries})
            if any(_is_unsafe(info) for info in entries):
                raise _corrupt("unsafe-path")
            names = [info.orig_filename for info in entries]
            if len(set(names)) != len(names):
                raise _corrupt("duplicate-entry")
            remaining = limits.max_inflated_bytes
            for info in entries:
                remaining -= _inflate(stream, info, remaining, limits)
            if not set(expected.required_parts) <= set(names):
                raise ToolError("type-mismatch")
    except (zipfile.BadZipFile, zlib.error, struct.error, EOFError, ValueError) as error:
        raise ToolError("corrupt-file") from error


def _inflate(stream: BinaryIO, info: zipfile.ZipInfo, remaining: int, limits: ArchiveLimits) -> int:
    """Inflate one entry until its data really ends and return the size."""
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
    if info.compress_type == zipfile.ZIP_STORED:
        size = info.compress_size
        head = stream.read(min(8, size))
    elif info.compress_type == zipfile.ZIP_DEFLATED:
        inflater = zlib.decompressobj(-zlib.MAX_WBITS)
        while not inflater.eof and size <= remaining:
            data = inflater.unconsumed_tail or stream.read(_CHUNK)
            if not data:
                raise _corrupt("truncated")
            output = inflater.decompress(data, _CHUNK)
            head = head or output[:8]
            size += len(output)
    else:
        raise _corrupt("unsupported-compression")

    if size > remaining:
        raise ToolError("archive-too-large", {"maxInflatedBytes": limits.max_inflated_bytes})
    if size != info.file_size:
        raise _corrupt("size-mismatch")
    if head.startswith(_NESTED):
        raise _corrupt("nested-archive")
    return size
