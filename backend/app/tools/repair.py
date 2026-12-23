"""Capability 12: rebuild a damaged PDF and say what could not be recovered."""

from typing import TYPE_CHECKING, Any

from app.filetypes import PDF
from app.tool import MIB, Output, Tool, ToolContext

if TYPE_CHECKING:
    from pikepdf import Pdf

_LOST_PAGE = "Pages tree includes non-dictionary object"


def run(ctx: ToolContext) -> dict[str, Any]:
    import pikepdf

    from app import pdf as tools
    from app.errors import ToolError

    ctx.stage("processing")
    rebuilt = False
    try:
        pdf = pikepdf.open(ctx.input_path, password=ctx.password or "")
        if len(pdf.pages) == 0:
            raise pikepdf.PdfError
    except pikepdf.PasswordError:
        raise
    except pikepdf.PdfError:
        data = tools.rebuild_page_tree(ctx.input_path.read_bytes())
        if data is None:
            raise ToolError("corrupt-file") from None
        source = ctx.work_dir / "rebuilt"
        source.write_bytes(data)
        rebuilt = True
        with tools.readable():
            pdf = pikepdf.open(source)
    with pdf, tools.readable():
        pages = len(pdf.pages)
        if pages == 0:
            raise ToolError("corrupt-file")
        ctx.check_pages(pages)
        ctx.pages = pages
        damaged = _fix_streams(pdf)
        empty, touched = _describe_pages(pdf, damaged)
        warnings = [str(item) for item in pdf.get_warnings()]
        report = {
            "damageFound": rebuilt or bool(warnings) or bool(damaged),
            "pages": pages,
            "lostPages": sum(_LOST_PAGE in item for item in warnings),
            "emptyPages": empty,
            "damagedPages": touched,
            "damagedStreams": len(damaged),
            "pageTreeRebuilt": rebuilt,
            "signaturesInvalidated": bool(tools.signatures(pdf)),
            "encrypted": pdf.is_encrypted,
        }
        tools.save(pdf, ctx.output_path)
    tools.check_output(ctx, pages)
    return report


def _fix_streams(pdf: "Pdf") -> set[tuple[int, int]]:
    """Replace damaged compressed streams by the part that can be read."""
    import zlib

    from pikepdf import Array, Dictionary, Name, Stream

    from app import pdf as tools

    instructions = {part.objgen for page in pdf.pages for part in tools.content_streams(page.obj)}
    damaged = set()
    for item in list(pdf.objects):
        if not isinstance(item, Stream):
            continue
        filters = item.get(Name.Filter)
        if isinstance(filters, Array) and len(filters) == 1:
            filters = filters[0]
        if filters != Name.FlateDecode:
            continue
        raw = item.read_raw_bytes()
        if tools.inflates(raw):
            continue
        damaged.add(item.objgen)
        parameters = item.get(Name.DecodeParms)
        if isinstance(parameters, Array) and len(parameters):
            parameters = parameters[0]
        if not isinstance(parameters, Dictionary):
            parameters = None
        content = tools.salvage(raw, 50 * MIB)
        if item.objgen in instructions:
            content = tools.complete_instructions(pdf, content)
        item.write(zlib.compress(content), filter=Name.FlateDecode, decode_parms=parameters)
    return damaged


def _describe_pages(pdf: "Pdf", damaged: set[tuple[int, int]]) -> tuple[list[int], list[int]]:
    """Numbers of the pages without content and of those with damaged content."""
    from app import pdf as tools

    empty, touched = [], []
    for number, page in enumerate(pdf.pages, 1):
        streams = tools.content_streams(page.obj)
        if any(part.objgen in damaged for part in streams):
            touched.append(number)
        if not any(part.read_raw_bytes() for part in streams):
            empty.append(number)
    return empty, touched


TOOL = Tool(
    id="repair",
    capabilities=(12,),
    accepts=(PDF,),
    output=Output("repaired.pdf", "application/pdf"),
    run=run,
    accepts_password=True,
    tolerates_damage=True,
    network_isolation="preferred",
)
