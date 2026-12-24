import pytest

from app.errors import ApiError
from app.filetypes import DOCX, PDF, check_magic


def test_finds_the_pdf_header_within_the_first_1024_bytes() -> None:
    assert check_magic(b"junk\r\n%PDF-1.7", "a.pdf", "application/pdf", (PDF,)) is PDF
    with pytest.raises(ApiError):
        check_magic(b"x" * 1024 + b"%PDF-1.7", "a.pdf", None, (PDF,))


@pytest.mark.parametrize(
    ("head", "name", "mime", "code"),
    [
        (b"\x89PNG\r\n", "a.pdf", "application/pdf", "type-mismatch"),
        (b"\x89PNG\r\n", "a.png", "image/png", "unsupported-type"),
        (b"\x89PNG\r\n", None, "application/pdf", "type-mismatch"),
        (b"PK\x03\x04", "a.docx", None, "unsupported-type"),
        (b"", "a.pdf", None, "type-mismatch"),
    ],
)
def test_wrong_content(head: bytes, name: str | None, mime: str | None, code: str) -> None:
    with pytest.raises(ApiError) as caught:
        check_magic(head, name, mime, (PDF,))
    assert caught.value.code == code


@pytest.mark.parametrize("name", ["a.doc", "a.docx"])
def test_the_old_office_formats_are_refused(name: str) -> None:
    """Their content cannot be measured or cleaned before LibreOffice opens it."""
    with pytest.raises(ApiError) as caught:
        check_magic(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", name, None, (DOCX,))
    expected = "type-mismatch" if name == "a.docx" else "unsupported-type"
    assert caught.value.code == expected


def test_zip_family_is_confirmed_later_in_the_child() -> None:
    assert check_magic(b"PK\x03\x04...", "a.docx", None, (PDF, DOCX)) is DOCX
