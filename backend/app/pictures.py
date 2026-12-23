"""Pictures of parts of a page. Never import this in the API process."""

import io
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import pypdfium2
from PIL import Image

from app.errors import ToolError
from app.layout import PageLayout, Picture
from app.tool import ToolContext

_DPI = 150
_MAX_PIXELS = 4_000_000


@contextmanager
def open_renderer(ctx: ToolContext) -> Iterator[Any]:
    try:
        document = pypdfium2.PdfDocument(ctx.input_path, password=ctx.password or None)
    except pypdfium2.PdfiumError as error:
        raise ToolError("corrupt-file") from error
    try:
        yield document
    finally:
        document.close()


def cut_out(document: Any, page: PageLayout, area: Picture) -> tuple[bytes, str]:
    """Return a part of a page as it looks, as PNG or JPEG, and its media type.

    The page is drawn instead of copying the image out of the file. That covers
    every colour space, mask and rotation.
    """
    width, height = area.x1 - area.x0, area.bottom - area.top
    scale = min(_DPI / 72, (_MAX_PIXELS / (width * height)) ** 0.5)
    source = document[page.number - 1]
    try:
        bitmap = source.render(
            scale=scale,
            crop=(area.x0, page.height - area.bottom, page.width - area.x1, area.top),
            may_draw_forms=False,
        )
        try:
            image = bitmap.to_pil().convert("RGB")
        finally:
            bitmap.close()
    finally:
        source.close()
    # Drawings are smaller as PNG and photos as JPEG.
    png, jpeg = _encode(image, "PNG", optimize=True), _encode(image, "JPEG", quality=85)
    return (png, "image/png") if len(png) <= len(jpeg) else (jpeg, "image/jpeg")


def _encode(image: Image.Image, kind: str, **options: Any) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, kind, **options)
    return buffer.getvalue()
