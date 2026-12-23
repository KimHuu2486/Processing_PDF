"""Reads a multipart upload straight to disk and counts what really arrives."""

import os
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import BinaryIO

from python_multipart.exceptions import FormParserError
from python_multipart.multipart import MultipartParser, parse_options_header

from app.errors import ApiError
from app.filetypes import HEAD_BYTES

_FIELD_LIMITS = {"options": 16 * 1024, "password": 1024}
_MAX_HEADER_BYTES = 8 * 1024
_OVERHEAD_BYTES = 64 * 1024


@dataclass
class Upload:
    """The client's file name is kept only to choose an error code."""

    size: int = 0
    head: bytes = b""
    filename: str | None = field(default=None, repr=False)
    media_type: str | None = None
    options: str | None = field(default=None, repr=False)
    password: str | None = field(default=None, repr=False)


def _invalid() -> ApiError:
    return ApiError("invalid-request")


class _Receiver:
    def __init__(self, target: BinaryIO, max_bytes: int) -> None:
        self.upload = Upload()
        self.complete = False
        self._target = target
        self._max_bytes = max_bytes
        self._seen: set[str] = set()
        self._part = ""
        self._value = bytearray()
        self._headers: dict[bytes, bytes] = {}
        self._header_name = b""
        self._header_value = b""
        self._header_bytes = 0

    def part_begin(self) -> None:
        self._headers = {}
        self._header_bytes = 0
        self._header_name = self._header_value = b""

    def _header_data(self, data: bytes) -> bytes:
        self._header_bytes += len(data)
        if self._header_bytes > _MAX_HEADER_BYTES:
            raise _invalid()
        return data

    def header_field(self, data: bytes, start: int, end: int) -> None:
        self._header_name += self._header_data(data[start:end])

    def header_value(self, data: bytes, start: int, end: int) -> None:
        self._header_value += self._header_data(data[start:end])

    def header_end(self) -> None:
        self._headers[self._header_name.lower()] = self._header_value
        self._header_name = self._header_value = b""

    def headers_finished(self) -> None:
        kind, parameters = parse_options_header(self._headers.get(b"content-disposition"))
        name = parameters.get(b"name", b"").decode("utf-8", "replace")
        if kind != b"form-data" or name in self._seen or name not in {"file", *_FIELD_LIMITS}:
            raise _invalid()
        self._seen.add(name)
        self._part = name
        self._value = bytearray()
        if name == "file":
            filename = parameters.get(b"filename")
            self.upload.filename = filename.decode("utf-8", "replace") if filename else None
            media_type = parse_options_header(self._headers.get(b"content-type"))[0]
            self.upload.media_type = media_type.decode("latin-1") or None

    def part_data(self, data: bytes, start: int, end: int) -> None:
        chunk = data[start:end]
        if self._part == "file":
            self.upload.size += len(chunk)
            if self.upload.size > self._max_bytes:
                raise ApiError("file-too-large", details={"maxBytes": self._max_bytes})
            if len(self.upload.head) < HEAD_BYTES:
                self.upload.head += chunk[: HEAD_BYTES - len(self.upload.head)]
            self._target.write(chunk)
            return
        self._value += chunk
        if len(self._value) > _FIELD_LIMITS[self._part]:
            raise ApiError("invalid-options") if self._part == "options" else _invalid()

    def part_end(self) -> None:
        if self._part == "file":
            return
        try:
            value = self._value.decode("utf-8")
        except UnicodeDecodeError:
            raise _invalid() from None
        if self._part == "options":
            self.upload.options = value
        else:
            self.upload.password = value or None

    def end(self) -> None:
        self.complete = True

    def check_complete(self) -> Upload:
        if not self.complete or "file" not in self._seen:
            raise _invalid()
        return self.upload


async def receive_upload(
    content_type: str | None, body: AsyncIterator[bytes], target: Path, max_bytes: int
) -> Upload:
    kind, parameters = parse_options_header(content_type)
    boundary = parameters.get(b"boundary")
    if kind != b"multipart/form-data" or not boundary:
        raise _invalid()
    with _create(target) as stream:
        receiver = _Receiver(stream, max_bytes)
        parser = MultipartParser(
            boundary,
            {
                "on_part_begin": receiver.part_begin,
                "on_part_data": receiver.part_data,
                "on_part_end": receiver.part_end,
                "on_header_field": receiver.header_field,
                "on_header_value": receiver.header_value,
                "on_header_end": receiver.header_end,
                "on_headers_finished": receiver.headers_finished,
                "on_end": receiver.end,
            },
        )
        total = 0
        try:
            async for chunk in body:
                total += len(chunk)
                if total > max_bytes + _OVERHEAD_BYTES:
                    raise ApiError("file-too-large", details={"maxBytes": max_bytes})
                parser.write(chunk)
        except FormParserError:
            raise _invalid() from None
    return receiver.check_complete()


def _create(target: Path) -> BinaryIO:
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC
    return os.fdopen(os.open(target, flags, 0o600), "wb")
