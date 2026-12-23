"""Capability 16: order a PDF so that browsers can show the first page early."""

from typing import Any

from app.filetypes import PDF
from app.tool import Output, Tool, ToolContext


def run(ctx: ToolContext) -> dict[str, Any]:
    import pikepdf

    from app import pdf as tools
    from app.errors import ToolError

    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        report = {
            "inputDamaged": tools.is_damaged(pdf),
            "signaturesInvalidated": bool(tools.signatures(pdf)),
            "encrypted": pdf.is_encrypted,
        }
        digests = tools.content_digests(pdf)
        tools.save(pdf, ctx.output_path, linearize=True)
    tools.check_output(ctx, len(digests), digests)
    with tools.readable(), pikepdf.open(ctx.output_path, password=ctx.password or "") as result:
        if not result.is_linearized or not result.check_linearization():
            raise ToolError("validation-failed")
    return report


TOOL = Tool(
    id="linearize",
    capabilities=(16,),
    accepts=(PDF,),
    output=Output("linearized.pdf", "application/pdf"),
    run=run,
    accepts_password=True,
    network_isolation="preferred",
)
