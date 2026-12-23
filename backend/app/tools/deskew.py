"""Capability 15: turn pages that were scanned at a small angle."""

import math
import shutil
from typing import Any

from app.errors import ToolError
from app.filetypes import PDF
from app.tool import Output, Tool, ToolContext, ToolLimits

_MIN_ANGLE = 0.2
"""Smaller angles cannot be seen, and correcting them would only blur scans."""
_MAX_REST = 0.5


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import pdf as tools
    from app import skew
    from app.pictures import open_renderer

    ctx.stage("processing")
    with open_renderer(ctx) as renderer:
        angles = []
        for index in range(len(renderer)):
            page = renderer[index]
            angles.append(skew.measure(page))
            page.close()
    turned = [index for index, angle in enumerate(angles) if angle and abs(angle) >= _MIN_ANGLE]

    signed = False
    if turned:
        with tools.open_input(ctx) as pdf:
            signed = bool(tools.signatures(pdf))
            for index in turned:
                _turn(pdf.pages[index], -(angles[index] or 0))
            tools.save(pdf, ctx.output_path)
        tools.check_output(ctx, len(angles))
        _check(ctx, turned)
    else:
        # Byte for byte, so a signature stays valid.
        shutil.copyfile(ctx.input_path, ctx.output_path)
    return {
        "changed": bool(turned),
        "pages": [
            {"page": index + 1, "angle": angle, "changed": index in turned}
            for index, angle in enumerate(angles)
        ],
        "signaturesInvalidated": signed,
    }


def _turn(page: Any, angle: float) -> None:
    """Rotate the content counterclockwise around the middle of the visible area."""
    from pikepdf import Matrix

    x0, y0, x1, y1 = (float(number) for number in page.cropbox)
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    turn = math.radians(angle)
    cos, sin = math.cos(turn), math.sin(turn)
    matrix = Matrix(cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y)
    page.contents_add(b"q %b cm\n" % matrix.encode(), prepend=True)
    page.contents_add(b"\nQ")
    _move_annotations(page, matrix)


def _move_annotations(page: Any, matrix: Any) -> None:
    """Keep links and marks on their words. Their boxes cannot be turned."""
    from pikepdf import Array, Dictionary, Name

    annotations = page.obj.get(Name.Annots)
    for item in annotations if isinstance(annotations, Array) else []:
        box = item.get(Name.Rect) if isinstance(item, Dictionary) else None
        if not isinstance(box, Array) or len(box) != 4:
            continue
        x0, y0, x1, y1 = (float(number) for number in box)
        x, y = matrix.transform(((x0 + x1) / 2, (y0 + y1) / 2))
        dx, dy = x - (x0 + x1) / 2, y - (y0 + y1) / 2
        item.Rect = Array([x0 + dx, y0 + dy, x1 + dx, y1 + dy])
        marks = item.get(Name.QuadPoints)
        if isinstance(marks, Array) and len(marks) % 2 == 0:
            numbers = [float(number) for number in marks]
            points = (matrix.transform(point) for point in zip(*[iter(numbers)] * 2, strict=True))
            item.QuadPoints = Array([number for point in points for number in point])


def _check(ctx: ToolContext, turned: list[int]) -> None:
    """Measure again on the result."""
    import pypdfium2

    from app import skew

    with pypdfium2.PdfDocument(ctx.output_path, password=ctx.password or None) as result:
        for index in turned:
            page = result[index]
            rest = skew.measure(page, max_angle=2.0)
            page.close()
            if rest is not None and abs(rest) > _MAX_REST:
                raise ToolError("validation-failed", {"page": index + 1})


TOOL = Tool(
    id="deskew",
    capabilities=(15,),
    accepts=(PDF,),
    output=Output("straight.pdf", "application/pdf"),
    run=run,
    limits=ToolLimits(max_pages=30, timeout_seconds=240, cpu_seconds=120),
    accepts_password=True,
    network_isolation="preferred",
)
