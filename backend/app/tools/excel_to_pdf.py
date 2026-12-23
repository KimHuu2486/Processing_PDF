"""Capability 20: Excel documents to PDF."""

from app.filetypes import XLSX
from app.office import run
from app.tool import NoOptions, Output, Tool, ToolLimits


class Options(NoOptions):
    fitToWidth: bool = False
    """Print all columns of a sheet on the width of one page."""


TOOL = Tool(
    id="excel-to-pdf",
    capabilities=(20,),
    accepts=(XLSX,),
    output=Output("spreadsheet.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(
        max_pages=100, timeout_seconds=180, cpu_seconds=120, address_space_bytes=None
    ),
)
