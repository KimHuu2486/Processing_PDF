"""Capability 31: tables with drawn lines to a spreadsheet, one sheet for each."""

from typing import Any

from app.errors import ToolError
from app.filetypes import PDF, XLSX
from app.tool import Output, Tool, ToolContext, ToolLimits


def run(ctx: ToolContext) -> dict[str, Any]:
    import openpyxl
    from openpyxl.utils import get_column_letter

    from app import layout
    from app.numbers import read_column

    ctx.stage("processing")
    book = openpyxl.Workbook()
    book.remove(book.active)
    with layout.open_pages(ctx) as pdf:
        pages = len(pdf.pages)
        for index in range(pages):
            for count, table in enumerate(layout.read_page(pdf, index).tables, 1):
                sheet = book.create_sheet(f"Page {index + 1} Table {count}")
                numbers = [read_column(list(texts)) for texts in zip(*table.rows, strict=True)]
                widths = [8] * len(table.rows[0])
                for row, texts in enumerate(table.rows, 1):
                    for column, text in enumerate(texts, 1):
                        if not text:
                            continue
                        widths[column - 1] = max(
                            widths[column - 1], *(len(line) + 2 for line in text.split("\n"))
                        )
                        cell = sheet.cell(row, column)
                        if number := numbers[column - 1][row - 1]:
                            cell.value, cell.number_format = number.value, number.format
                        else:
                            _write_text(cell, text)
                for column, width in enumerate(widths, 1):
                    sheet.column_dimensions[get_column_letter(column)].width = min(width, 60)
    if not book.worksheets:
        raise ToolError("no-tables-found")
    book.save(ctx.output_path)

    ctx.stage("validating")
    tables = len(book.worksheets)
    with ctx.output_path.open("rb") as stream:
        if len(openpyxl.load_workbook(stream, read_only=True).sheetnames) != tables:
            raise ToolError("validation-failed")
    return {"pages": pages, "tables": tables}


def _write_text(cell: Any, text: str) -> None:
    """Text that starts like a formula must never become one, not even after editing."""
    from openpyxl.styles import Alignment

    cell.value = text
    cell.data_type = "s"
    if text[0] in "=+-@\t\r":
        cell.quotePrefix = True
    if "\n" in text:
        cell.alignment = Alignment(wrap_text=True, vertical="top")


TOOL = Tool(
    id="pdf-to-excel",
    capabilities=(31,),
    accepts=(PDF,),
    output=Output("tables.xlsx", XLSX.media_type),
    run=run,
    limits=ToolLimits(max_pages=50, timeout_seconds=180, cpu_seconds=120),
    accepts_password=True,
    network_isolation="preferred",
)
