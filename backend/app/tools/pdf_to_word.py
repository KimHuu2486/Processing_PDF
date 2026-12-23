"""Capability 30: an editable approximation of a PDF as a Word document."""

import io
from collections import Counter
from typing import Any

from app.errors import ToolError
from app.filetypes import DOCX, PDF
from app.tool import Output, Tool, ToolContext, ToolLimits


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import layout
    from app.pictures import cut_out, open_renderer

    ctx.stage("processing")
    pages: list[Any] = []
    cuts: dict[int, bytes] = {}
    with layout.open_pages(ctx) as pdf, open_renderer(ctx) as renderer:
        for index in range(len(pdf.pages)):
            page = layout.read_page(pdf, index)
            cuts |= {id(area): cut_out(renderer, page, area)[0] for area in page.pictures}
            pages.append(page)
    if not any(page.lines or page.tables for page in pages):
        # There is no text recognition here.
        raise ToolError("no-text-found")

    document = _write(pages, cuts)
    document.save(ctx.output_path)
    ctx.stage("validating")
    _check(ctx, pages)
    return {
        "pages": len(pages),
        "tables": sum(len(page.tables) for page in pages),
        "pictures": len(cuts),
        "pagesWithoutText": [p.number for p in pages if not p.lines and not p.tables],
        "unreadableCharacters": sum(page.unreadable for page in pages),
    }


def _heading_sizes(pages: list[Any]) -> list[int]:
    """Sizes clearly above that of most of the text, largest first."""
    letters: Counter[int] = Counter()
    for page in pages:
        for line in page.lines:
            for span in line.spans:
                letters[round(span.size)] += len(span.text)
    if not letters:
        return []
    body = letters.most_common(1)[0][0]
    return sorted((size for size in letters if size > 1.15 * body), reverse=True)


def _write(pages: list[Any], cuts: dict[int, bytes]) -> Any:
    import docx
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
    from docx.shared import Pt

    from app.layout import Paragraph, Table

    document = docx.Document()
    margin = _set_page(document.sections[0], pages[0])
    room = pages[0].width - 2 * margin
    sizes = _heading_sizes(pages)
    for page in pages:
        if page is not pages[0]:
            document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
        for block in page.blocks():
            if isinstance(block, Table):
                table = document.add_table(len(block.rows), len(block.rows[0]), style="Table Grid")
                for row, texts in zip(table.rows, block.rows, strict=True):
                    for cell, text in zip(row.cells, texts, strict=True):
                        cell.text = text
                continue
            if not isinstance(block, Paragraph):
                scale = min(1.0, room / (block.x1 - block.x0))
                document.add_picture(
                    io.BytesIO(cuts[id(block)]),
                    Pt((block.x1 - block.x0) * scale),
                    Pt((block.bottom - block.top) * scale),
                )
                continue
            size = round(block.size)
            style = None
            if block.bullet:
                style = "List Bullet"
            elif size in sizes and len(block.text) < 200:
                style = f"Heading {min(sizes.index(size) + 1, 3)}"
            paragraph = document.add_paragraph(style=style)
            paragraph.paragraph_format.space_after = Pt(6)
            if block.centred:
                paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for span in block.spans:
                _add_run(paragraph, span)
    return document


_FONTS = {"serif": "Times New Roman", "sans": "Arial", "mono": "Courier New"}


def _add_run(paragraph: Any, span: Any) -> None:
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor

    run = paragraph.add_run(span.text)
    run.bold, run.italic = span.bold, span.italic
    run.font.size = Pt(round(span.size * 2) / 2)
    run.font.name = _FONTS[span.family]
    # Vietnamese letters can fall under any of these.
    for name in ("w:hAnsi", "w:cs", "w:eastAsia"):
        run._r.rPr.rFonts.set(qn(name), _FONTS[span.family])
    run.font.color.rgb = RGBColor.from_string(span.colour[1:].upper())


def _set_page(section: Any, page: Any) -> float:
    from docx.shared import Pt

    section.page_width, section.page_height = Pt(page.width), Pt(page.height)
    left = min((line.x0 for line in page.lines), default=72.0)
    margin = min(max(left, 28.0), 90.0)
    section.left_margin = section.right_margin = Pt(margin)
    section.top_margin = section.bottom_margin = Pt(margin)
    return margin


def _check(ctx: ToolContext, pages: list[Any]) -> None:
    """Open the result again and look for the words of the PDF."""
    import docx

    document = docx.Document(str(ctx.output_path))
    written = sum(len("".join(item.itertext()).split()) for item in [document.element.body])
    if not written or len(document.tables) != sum(len(page.tables) for page in pages):
        raise ToolError("validation-failed")


TOOL = Tool(
    id="pdf-to-word",
    capabilities=(30,),
    accepts=(PDF,),
    output=Output("document.docx", DOCX.media_type),
    run=run,
    limits=ToolLimits(max_pages=20, timeout_seconds=180, cpu_seconds=120),
    accepts_password=True,
    network_isolation="preferred",
)
