"""Checks of the input that need a parser. Runs in a child process."""

from app.archives import ArchiveLimits, check_archive
from app.errors import ToolError
from app.tool import ToolContext


def inspect_input(ctx: ToolContext, tolerates_damage: bool) -> int | None:
    """Return the page count, or None when the type has no pages."""
    if ctx.file_type.family == "zip":
        check_archive(ctx.input_path, ArchiveLimits(), ctx.file_type)
        return None
    return _count_pages(ctx, tolerates_damage)


def _count_pages(ctx: ToolContext, tolerates_damage: bool) -> int | None:
    # Office tools need the memory for LibreOffice.
    import pikepdf

    try:
        with pikepdf.open(ctx.input_path, password=ctx.password or "") as pdf:
            pages = len(pdf.pages)
    except pikepdf.PasswordError as error:
        raise ToolError("wrong-password" if ctx.password else "encrypted-pdf") from error
    except pikepdf.PdfError as error:
        if tolerates_damage:
            return None
        raise ToolError("corrupt-file") from error
    if pages == 0 and not tolerates_damage:
        raise ToolError("corrupt-file", {"reason": "no-pages"})
    ctx.check_pages(pages)
    return pages
