"""Finds the pictures of a PDF and makes them smaller. Never import this in the API process."""

import io
from collections.abc import Iterator
from dataclasses import dataclass

import pikepdf
from pikepdf import Array, Dictionary, Matrix, Name, Object, Pdf, Stream
from PIL import Image

_MAX_PIXELS = 36_000_000
"""An A4 page at 600 DPI. Larger pictures do not fit into the memory."""
_MAX_DEPTH = 5
_LOSSLESS = {"/FlateDecode", "/LZWDecode", "/RunLengthDecode", "None"}
_WORTH_RESIZING = 1.2


@dataclass
class Use:
    stream: Stream
    width: float
    """The largest size at which the picture is shown, in points."""
    height: float


@dataclass(frozen=True)
class Level:
    dpi: int
    quality: int


def find(pdf: Pdf) -> list[Use]:
    """Pictures on pages and in the forms that pages use."""
    found: dict[tuple[int, int], Use] = {}
    for page in pdf.pages:
        for stream, matrix in _drawn(page.obj, page.obj.get(Name.Resources), Matrix(), 0):
            width = (matrix.a**2 + matrix.b**2) ** 0.5
            height = (matrix.c**2 + matrix.d**2) ** 0.5
            use = found.setdefault(stream.objgen, Use(stream, 0, 0))
            use.width, use.height = max(use.width, width), max(use.height, height)
    return list(found.values())


def _drawn(
    content: Object, resources: Object | None, matrix: Matrix, depth: int
) -> Iterator[tuple[Stream, Matrix]]:
    objects = resources.get(Name.XObject) if isinstance(resources, Dictionary) else None
    if not isinstance(objects, Dictionary):
        return
    stack: list[Matrix] = []
    try:
        instructions = pikepdf.parse_content_stream(content, "q Q cm Do")
    except pikepdf.PdfError:
        return
    for instruction in instructions:
        operands, name = instruction.operands, str(instruction.operator)
        if name == "q":
            stack.append(matrix)
        elif name == "Q":
            matrix = stack.pop() if stack else matrix
        elif name == "cm" and len(operands) == 6:
            matrix = Matrix(*(float(number) for number in operands)) @ matrix
        elif name == "Do" and operands:
            item = objects.get(str(operands[0]))
            if not isinstance(item, Stream):
                continue
            if item.get(Name.Subtype) == Name.Image:
                yield item, matrix
            elif item.get(Name.Subtype) == Name.Form and depth < _MAX_DEPTH:
                own = item.get(Name.Matrix)
                inner = Matrix(own) @ matrix if isinstance(own, Array) else matrix
                yield from _drawn(item, item.get(Name.Resources, resources), inner, depth + 1)


def _mode(stream: Stream) -> str | None:
    """How to read a picture, or None for one that must stay as it is."""
    if (
        stream.get(Name.ImageMask)
        or Name.Decode in stream
        or isinstance(stream.get(Name.Mask), Array)
    ):
        return None
    mask = stream.get(Name.SMask)
    if isinstance(mask, Stream) and Name.Matte in mask:
        return None
    if stream.get(Name.BitsPerComponent) != 8:
        return None
    space = stream.get(Name.ColorSpace)
    if isinstance(space, Array) and len(space) == 2:
        if space[0] == Name.ICCBased and isinstance(space[1], Stream):
            return {1: "L", 3: "RGB"}.get(int(space[1].get(Name.N, 0)))
        return {"/CalRGB": "RGB", "/CalGray": "L"}.get(str(space[0]))
    return {"/DeviceRGB": "RGB", "/DeviceGray": "L"}.get(str(space))


def reduce(use: Use, level: Level) -> bool:
    """Replace a picture when that saves space. Return whether it did."""
    stream = use.stream
    mode = _mode(stream)
    width, height = int(stream.get(Name.Width, 0)), int(stream.get(Name.Height, 0))
    if mode is None or not 0 < width * height <= _MAX_PIXELS or not use.width or not use.height:
        return False
    filters = stream.get(Name.Filter)
    names = [str(name) for name in filters] if isinstance(filters, Array) else [str(filters)]
    if names != ["/DCTDecode"] and set(names) - _LOSSLESS:
        return False

    factor = max(use.width / 72 * level.dpi / width, use.height / 72 * level.dpi / height)
    size = (width, height)
    if factor * _WORTH_RESIZING < 1:
        size = (max(1, round(width * factor)), max(1, round(height * factor)))
    try:
        if names == ["/DCTDecode"]:
            data = io.BytesIO(stream.read_raw_bytes())
            image: Image.Image = Image.open(data, formats=["JPEG"])
            if image.size != (width, height) or image.mode != mode:
                return False
            # Decodes at a part of the size, which saves time and memory.
            image.draft(mode, (size[0] * 2, size[1] * 2))
        else:
            image = Image.frombytes(mode, (width, height), stream.read_bytes())
        if image.size != size:
            image = image.resize(size, Image.Resampling.LANCZOS)
        buffer = io.BytesIO()
        image.save(buffer, "JPEG", quality=level.quality, optimize=True)
    except (pikepdf.PdfError, OSError, ValueError, SyntaxError):
        # A damaged picture stays as it is.
        return False
    # Every new compression loses a little, so it must be worth it.
    if len(buffer.getvalue()) > 0.9 * len(stream.read_raw_bytes()):
        return False
    stream.write(buffer.getvalue(), filter=Name.DCTDecode)
    stream.Width, stream.Height = size
    return True
