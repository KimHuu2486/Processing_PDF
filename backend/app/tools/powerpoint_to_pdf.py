"""Capability 21: PowerPoint documents to PDF."""

from app.filetypes import PPTX
from app.office import run
from app.tool import Output, Tool, ToolLimits

TOOL = Tool(
    id="powerpoint-to-pdf",
    capabilities=(21,),
    accepts=(PPTX,),
    output=Output("presentation.pdf", "application/pdf"),
    run=run,
    limits=ToolLimits(max_pages=40, timeout_seconds=180, cpu_seconds=120, address_space_bytes=None),
)
