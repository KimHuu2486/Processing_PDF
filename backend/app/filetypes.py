"""Accepted file types and the check of their first bytes."""

from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import Literal

from app.errors import ApiError

HEAD_BYTES = 1024
Family = Literal["pdf", "zip"]
_OOXML = "application/vnd.openxmlformats-officedocument."


@dataclass(frozen=True)
class FileType:
    id: str
    family: Family
    extension: str
    media_type: str
    required_parts: tuple[str, ...] = ()
    """Entries that a ZIP-based type must contain. Checked in the child process."""
    folder: str = ""
    """Where a ZIP-based type keeps its parts."""


PDF = FileType("pdf", "pdf", ".pdf", "application/pdf")
DOCX = FileType(
    "docx",
    "zip",
    ".docx",
    _OOXML + "wordprocessingml.document",
    ("[Content_Types].xml", "word/document.xml"),
    "word",
)
XLSX = FileType(
    "xlsx",
    "zip",
    ".xlsx",
    _OOXML + "spreadsheetml.sheet",
    ("[Content_Types].xml", "xl/workbook.xml"),
    "xl",
)
PPTX = FileType(
    "pptx",
    "zip",
    ".pptx",
    _OOXML + "presentationml.presentation",
    ("[Content_Types].xml", "ppt/presentation.xml"),
    "ppt",
)
OOXML = (DOCX, XLSX, PPTX)
FILE_TYPES = {item.id: item for item in (PDF, *OOXML)}


def _family(head: bytes) -> Family | None:
    if b"%PDF-" in head[:HEAD_BYTES]:
        return "pdf"
    if head.startswith(b"PK\x03\x04"):
        return "zip"
    return None


def check_magic(
    head: bytes, filename: str | None, media_type: str | None, accepted: tuple[FileType, ...]
) -> FileType:
    """Return the accepted type that the content belongs to.

    The name and media type sent by the client only choose between error codes
    and between types that share a signature.
    """
    extension = PurePosixPath(filename or "").suffix.lower()
    declared = [item for item in accepted if extension == item.extension] or [
        item for item in accepted if not extension and media_type == item.media_type
    ]
    family = _family(head)
    for item in (*declared, *accepted):
        if item.family == family:
            return item
    raise ApiError("type-mismatch" if declared else "unsupported-type")
