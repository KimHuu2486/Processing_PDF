"""Capability 19: Word documents to PDF."""

from app.filetypes import DOCX
from app.office import run
from app.tool import Output, Tool, ToolLimits

TOOL = Tool(
    id="word-to-pdf",
    capabilities=(19,),
    accepts=(DOCX,),
    output=Output("document.pdf", "application/pdf"),
    run=run,
    limits=ToolLimits(
        max_pages=100, timeout_seconds=180, cpu_seconds=120, address_space_bytes=None
    ),
)
