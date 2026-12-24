"""Capability 34: PDF to PDF/A-2b, for archiving. Only veraPDF decides what passes."""

import io
from typing import Any

from app.errors import ToolError
from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext, ToolLimits

_DPI = 150
_MAX_PIXELS = 9_000_000


class Options(NoOptions):
    asPictures: bool = False
    """Replace every page by a picture of it. This works with files that fail
    otherwise, but the text can no longer be selected or searched."""


def run(ctx: ToolContext) -> dict[str, Any]:
    import pikepdf
    from pikepdf import pdfa

    from app import pdf as tools
    from app import verapdf

    ctx.stage("processing")
    with tools.open_input(ctx) as source:
        damaged = tools.is_damaged(source)
        signed = bool(tools.signatures(source))
        encrypted = source.is_encrypted
        if ctx.options.asPictures:
            pdf = _as_pictures(ctx)
            digests = None
        else:
            pdf = source
            digests = tools.content_digests(source)
        pages = len(pdf.pages)
        try:
            pdfa.prepare(pdf, verapdf.FLAVOUR)
        except pikepdf.PdfError as error:
            raise ToolError("conversion-failed") from error
        # The standard forbids encryption.
        pdf.save(ctx.output_path, encryption=False)
        pdf.close()
    tools.check_output(ctx, pages, digests)

    if rules := verapdf.failed_rules(ctx.output_path, ctx.work_dir):
        raise ToolError("validation-failed", {"standard": verapdf.STANDARD, "rules": rules[:20]})
    return {
        "standard": verapdf.STANDARD,
        "asPictures": ctx.options.asPictures,
        "pages": pages,
        "inputDamaged": damaged,
        "signaturesInvalidated": signed,
        "encryptionRemoved": encrypted,
    }


def _as_pictures(ctx: ToolContext) -> Any:
    from pikepdf import Dictionary, Name, Pdf

    from app.pictures import open_renderer

    result = Pdf.new()
    with open_renderer(ctx) as renderer:
        renderer.init_forms()
        for index in range(len(renderer)):
            page = renderer[index]
            width, height = page.get_size()
            scale = min(_DPI / 72, (_MAX_PIXELS / (width * height)) ** 0.5)
            bitmap = page.render(scale=scale)
            image = bitmap.to_pil().convert("RGB")
            buffer = io.BytesIO()
            image.save(buffer, "JPEG", quality=85)
            stream = result.make_stream(buffer.getvalue())
            stream.Type, stream.Subtype = Name.XObject, Name.Image
            stream.Width, stream.Height = image.size
            stream.ColorSpace, stream.BitsPerComponent = Name.DeviceRGB, 8
            stream.Filter = Name.DCTDecode
            bitmap.close()
            page.close()
            target = result.add_blank_page(page_size=(width, height))
            target.obj.Resources = Dictionary(XObject=Dictionary(Page=stream))
            target.obj.Contents = result.make_stream(
                b"q %f 0 0 %f 0 0 cm /Page Do Q" % (width, height)
            )
    return result


TOOL = Tool(
    id="pdf-to-pdfa",
    capabilities=(34,),
    accepts=(PDF,),
    output=Output("archive.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(max_pages=30, timeout_seconds=240, cpu_seconds=120, address_space_bytes=None),
    accepts_password=True,
)
