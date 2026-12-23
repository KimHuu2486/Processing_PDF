"""Capability 11: make a PDF smaller by reducing its pictures."""

from typing import Any, Literal

from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext, ToolLimits

LEVELS = {"light": (200, 85), "balanced": (150, 75), "strong": (100, 60)}
"""Resolution at the size at which a picture is shown, and JPEG quality."""


class Options(NoOptions):
    level: Literal["light", "balanced", "strong"] = "balanced"


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import images
    from app import pdf as tools

    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        damaged = tools.is_damaged(pdf)
        signed = bool(tools.signatures(pdf))
        encrypted = pdf.is_encrypted
        digests = tools.content_digests(pdf)
        level = images.Level(*LEVELS[ctx.options.level])
        uses = images.find(pdf)
        reduced = sum(images.reduce(use, level) for use in uses)
        tools.save_small(pdf, ctx.output_path)
    tools.check_output(ctx, len(digests), digests)
    sizes = tools.keep_smaller(ctx)
    return {
        **sizes,
        "images": {"found": len(uses), "reduced": reduced if sizes["changed"] else 0},
        "inputDamaged": damaged,
        "signaturesInvalidated": signed and sizes["changed"],
        "encrypted": encrypted,
    }


TOOL = Tool(
    id="compress",
    capabilities=(11,),
    accepts=(PDF,),
    output=Output("compressed.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(timeout_seconds=120, cpu_seconds=90),
    accepts_password=True,
    network_isolation="preferred",
)
