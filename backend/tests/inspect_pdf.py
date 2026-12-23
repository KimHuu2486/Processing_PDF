"""Looks inside a PDF without the library that wrote it.

Works on bytes: every stream is inflated, including object streams, and the
result is searched as plain text and as UTF-16.
"""

import re
import zlib

from pdfminer.high_level import extract_text


def expanded(data: bytes) -> bytes:
    """All bytes of the file followed by the content of every stream."""
    parts = [data]
    for match in re.finditer(rb"stream\r?\n", data):
        if data[: match.start()].endswith(b"end"):
            continue
        inflater = zlib.decompressobj()
        try:
            parts.append(inflater.decompress(data[match.end() :]))
        except zlib.error:
            continue
    return b"\n".join(parts)


def contains(data: bytes, text: str) -> bool:
    content = expanded(data)
    forms = [text.encode(), text.encode("utf-16-be"), text.encode("utf-16-le")]
    forms += [form.hex().encode() for form in forms]
    lowered = content.lower()
    return any(form.lower() in lowered for form in forms)


def page_texts(data: bytes, password: str = "") -> list[str]:
    import io

    text = extract_text(io.BytesIO(data), password=password)
    return [page.strip() for page in text.split("\f")[:-1]]
