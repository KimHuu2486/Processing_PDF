"""Office files for the tests, ordinary and hostile."""

import io
import re
import zipfile
from collections.abc import Callable

import docx
import openpyxl
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image
from pptx import Presentation
from pptx.util import Inches

VIETNAMESE = "Tiếng Việt: Đường phố Hà Nội, trường học, nghĩa vụ, cửa sổ, ưu đãi 1.250.000 ₫"
RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_PACKAGE = "http://schemas.openxmlformats.org/package/2006/relationships"


def png(colour: tuple[int, int, int] = (0, 0, 255), size: tuple[int, int] = (40, 40)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, colour).save(buffer, "PNG")
    return buffer.getvalue()


def _saved(document: object) -> bytes:
    buffer = io.BytesIO()
    document.save(buffer)  # type: ignore[attr-defined]
    return buffer.getvalue()


def word(*paragraphs: str, font: str | None = None, picture: bytes | None = None) -> bytes:
    document = docx.Document()
    if font:
        document.styles["Normal"].font.name = font
    for text in paragraphs or ("Hello",):
        document.add_paragraph(text)
    if picture:
        document.add_picture(io.BytesIO(picture), width=914400)
    return _saved(document)


def word_with_field(*instructions: str, cached: str = "cached result") -> bytes:
    """A field whose instruction can be spread over several runs."""
    document = docx.Document()
    paragraph = document.add_paragraph()

    def mark(kind: str) -> None:
        element = OxmlElement("w:fldChar")
        element.set(qn("w:fldCharType"), kind)
        paragraph.add_run()._r.append(element)

    mark("begin")
    for text in instructions:
        element = OxmlElement("w:instrText")
        element.text = text
        element.set(qn("xml:space"), "preserve")
        paragraph.add_run()._r.append(element)
    mark("separate")
    paragraph.add_run(cached)
    mark("end")
    return _saved(document)


def excel(rows: list[list[object]], change: Callable[..., object] | None = None) -> bytes:
    book = openpyxl.Workbook()
    sheet = book.active
    assert sheet is not None
    for row in rows:
        sheet.append(row)
    if change:
        change(book, sheet)
    return _saved(book)


def powerpoint(*titles: str, picture: bytes | None = None) -> bytes:
    deck = Presentation()
    for title in titles or ("Hello",):
        slide = deck.slides.add_slide(deck.slide_layouts[5])
        slide.shapes.title.text = title
        if picture:
            slide.shapes.add_picture(io.BytesIO(picture), Inches(1), Inches(2), Inches(2))
    return _saved(deck)


def edit(data: bytes, change: Callable[[dict[str, bytes]], object]) -> bytes:
    """Change the parts of a package."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        parts = {name: archive.read(name) for name in archive.namelist()}
    change(parts)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in parts.items():
            archive.writestr(name, content)
    return buffer.getvalue()


def add_relationship(parts: dict[str, bytes], rels: str, kind: str, target: str, mode: str) -> None:
    kind = kind if "://" in kind else f"{RELS}/{kind}"
    entry = f'<Relationship Id="rIdX{len(parts)}" Type="{kind}" Target="{target}" {mode}/>'
    empty = f'<Relationships xmlns="{_PACKAGE}"></Relationships>'.encode()
    parts[rels] = parts.get(rels, empty).replace(
        b"</Relationships>", entry.encode() + b"</Relationships>"
    )


def link_pictures(data: bytes, target: str) -> bytes:
    """Turn the pictures inside a document into links to somewhere else."""

    def change(parts: dict[str, bytes]) -> None:
        for name, content in parts.items():
            if name.endswith(".rels"):
                parts[name] = re.sub(
                    rb'<Relationship (?=[^>]*relationships/image")([^>]*?)Target="[^"]*"([^>]*?)/>',
                    lambda m: (
                        b'<Relationship %bTarget="%b" TargetMode="External"%b/>'
                        % (m[1], target.encode(), m[2])
                    ),
                    content,
                )
            elif name.endswith(".xml"):
                parts[name] = content.replace(b"r:embed=", b"r:link=")

    return edit(data, change)


def with_macros(data: bytes) -> bytes:
    def change(parts: dict[str, bytes]) -> None:
        parts["word/vbaProject.bin"] = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 100
        add_relationship(
            parts,
            "word/_rels/document.xml.rels",
            "http://schemas.microsoft.com/office/2006/relationships/vbaProject",
            "vbaProject.bin",
            "",
        )

    return edit(data, change)
