"""Stands for an Office or HTML tool: it must not run without network isolation."""

from typing import Any

from app.filetypes import DOCX, PDF
from app.tool import Output, Tool, ToolContext


def run(ctx: ToolContext) -> dict[str, Any]:
    ctx.output_path.write_bytes(b"done")
    return {}


TOOL = Tool(
    id="probe-strict",
    capabilities=(),
    accepts=(DOCX, PDF),
    output=Output("out.bin", "application/octet-stream"),
    run=run,
)
