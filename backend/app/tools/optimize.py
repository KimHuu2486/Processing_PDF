"""Capability 13: make a PDF smaller without changing what it shows."""

import shutil
from typing import Any

from app.filetypes import PDF
from app.tool import Output, Tool, ToolContext


def run(ctx: ToolContext) -> dict[str, Any]:
    import pikepdf

    from app import pdf as tools

    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        damaged = tools.is_damaged(pdf)
        signed = bool(tools.signatures(pdf))
        encrypted = pdf.is_encrypted
        digests = tools.content_digests(pdf)
        pdf.remove_unreferenced_resources()
        pikepdf.settings.set_flate_compression_level(9)
        tools.save(
            pdf,
            ctx.output_path,
            compress_streams=True,
            recompress_flate=True,
            object_stream_mode=pikepdf.ObjectStreamMode.generate,
        )
    tools.check_output(ctx, len(digests), digests)

    before = ctx.input_path.stat().st_size
    after = ctx.output_path.stat().st_size
    changed = after < before
    if not changed:
        # The original is returned byte for byte, so a signature stays valid.
        shutil.copyfile(ctx.input_path, ctx.output_path)
    return {
        "changed": changed,
        "inputBytes": before,
        "outputBytes": after if changed else before,
        "inputDamaged": damaged,
        "signaturesInvalidated": signed and changed,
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
