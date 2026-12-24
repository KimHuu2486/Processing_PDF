"""Synthetic files for the tests. Nothing is downloaded or stored."""

import io
import zipfile

import pikepdf
from pikepdf import Dictionary, Name, Pdf


def page_text(number: int) -> bytes:
    return b"BT /F1 12 Tf 50 700 Td (Visible page %d) Tj ET\n" % number


def new_pdf(pages: int = 3, repeat: int = 1) -> Pdf:
    pdf = Pdf.new()
    font = pdf.make_indirect(
        Dictionary(Type=Name.Font, Subtype=Name.Type1, BaseFont=Name.Helvetica)
    )
    for number in range(1, pages + 1):
        page = pdf.add_blank_page(page_size=(612, 792))
        page.obj.Resources = Dictionary(Font=Dictionary(F1=font))
        page.obj.Contents = pdf.make_stream(page_text(number) * repeat)
    return pdf


def to_bytes(pdf: Pdf, **kwargs: object) -> bytes:
    buffer = io.BytesIO()
    options: dict[str, object] = {"object_stream_mode": pikepdf.ObjectStreamMode.disable}
    pdf.save(buffer, **{**options, **kwargs})  # type: ignore[arg-type]
    return buffer.getvalue()


def make_pdf(pages: int = 3, repeat: int = 1, **kwargs: object) -> bytes:
    return to_bytes(new_pdf(pages, repeat), **kwargs)


def encrypted_pdf(user: str = "", owner: str = "owner-pw", pages: int = 2) -> bytes:
    return make_pdf(
        pages,
        encryption=pikepdf.Encryption(
            user=user, owner=owner, R=6, allow=pikepdf.Permissions(extract=False)
        ),
    )


def make_docx(entries: dict[str, bytes] | None = None) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<w:document/>")
        for name, data in (entries or {}).items():
            archive.writestr(name, data)
    return buffer.getvalue()


def make_bomb(inflated_bytes: int) -> bytes:
    """A small document with one entry that inflates to a lot of zeros."""
    buffer = io.BytesIO(make_docx())
    block = bytes(1024 * 1024)
    with (
        zipfile.ZipFile(buffer, "a", zipfile.ZIP_DEFLATED) as archive,
        archive.open("word/x.xml", "w") as entry,
    ):
        for _ in range(inflated_bytes // len(block)):
            entry.write(block)
    return buffer.getvalue()
