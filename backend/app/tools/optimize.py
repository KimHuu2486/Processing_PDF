"""Capability 13: make a PDF smaller without changing what it shows."""

from typing import Any

from app.filetypes import PDF
from app.tool import Output, Tool, ToolContext


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import pdf as tools

    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        damaged = tools.is_damaged(pdf)
        signed = bool(tools.signatures(pdf))
        encrypted = pdf.is_encrypted
        digests = tools.content_digests(pdf)
        tools.save_small(pdf, ctx.output_path)
    tools.check_output(ctx, len(digests), digests)
    sizes = tools.keep_smaller(ctx)
    return {
        **sizes,
        "inputDamaged": damaged,
        "signaturesInvalidated": signed and sizes["changed"],
        "encrypted": encrypted,
    }


TOOL = Tool(
    id="optimize",
    capabilities=(13,),
    accepts=(PDF,),
    output=Output("optimized.pdf", "application/pdf"),
    run=run,
    accepts_password=True,
    network_isolation="preferred",
)
