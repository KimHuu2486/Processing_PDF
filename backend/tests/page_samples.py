"""PDF pages drawn from single pieces of text, lines and pictures."""

import io
from dataclasses import dataclass, field

from pikepdf import Array, Dictionary, Name, Pdf
from PIL import Image

from tests.samples import to_bytes

FONTS = {
    "regular": "Helvetica",
    "bold": "Helvetica-Bold",
    "italic": "Helvetica-Oblique",
    "both": "Helvetica-BoldOblique",
}
LINE = 14


@dataclass
class Page:
    """Positions are measured from the top left corner, as people read."""

    width: float = 595
    height: float = 842
    content: list[bytes] = field(default_factory=list)
    pictures: list[Image.Image] = field(default_factory=list)

    def text(
        self, x: float, y: float, text: str, size: float = 11, font: str = "regular"
    ) -> "Page":
        safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        self.content.append(
            b"BT /%b %f Tf %f %f Td (%b) Tj ET"
            % (font.encode(), size, x, self.height - y - size, safe.encode("cp1252"))
        )
        return self

    def lines(self, x: float, y: float, *lines: str, size: float = 11) -> "Page":
        for index, line in enumerate(lines):
            self.text(x, y + index * LINE, line, size)
        return self

    def grid(self, x: float, y: float, rows: list[list[str]], width: float = 100) -> "Page":
        """A table with drawn lines."""
        height = 20
        bottom, right = y + height * len(rows), x + width * len(rows[0])
        for index in range(len(rows) + 1):
            self._line(x, y + index * height, right, y + index * height)
        for index in range(len(rows[0]) + 1):
            self._line(x + index * width, y, x + index * width, bottom)
        for row, cells in enumerate(rows):
            for column, cell in enumerate(cells):
                if cell:
                    self.text(x + column * width + 4, y + row * height + 4, cell, 10)
        return self

    def _line(self, x0: float, y0: float, x1: float, y1: float) -> None:
        top = self.height
        self.content.append(b"%f %f m %f %f l S" % (x0, top - y0, x1, top - y1))

    def picture(
        self, x: float, y: float, width: float, height: float, colour: tuple[int, int, int]
    ) -> "Page":
        self.pictures.append(Image.new("RGB", (60, 40), colour))
        self.content.append(
            b"q %f 0 0 %f %f %f cm /P%d Do Q"
            % (width, height, x, self.height - y - height, len(self.pictures))
        )
        return self


def draw(*pages: Page, **kwargs: object) -> bytes:
    pdf = Pdf.new()
    fonts = Dictionary()
    for name, base in FONTS.items():
        fonts[f"/{name}"] = pdf.make_indirect(
            Dictionary(
                Type=Name.Font,
                Subtype=Name.Type1,
                BaseFont=Name("/" + base),
                Encoding=Name.WinAnsiEncoding,
            )
        )
    for item in pages:
        page = pdf.add_blank_page(page_size=(item.width, item.height))
        pictures = Dictionary()
        for index, picture in enumerate(item.pictures, 1):
            stream = pdf.make_stream(picture.tobytes())
            stream.Type, stream.Subtype = Name.XObject, Name.Image
            stream.Width, stream.Height = picture.size
            stream.ColorSpace, stream.BitsPerComponent = Name.DeviceRGB, 8
            pictures[f"/P{index}"] = stream
        page.obj.Resources = Dictionary(Font=fonts, XObject=pictures)
        page.obj.Contents = pdf.make_stream(b"\n".join(item.content))
        page.obj.MediaBox = Array([0, 0, item.width, item.height])
    return to_bytes(pdf, **kwargs)


def scan() -> bytes:
    """A page that is only a picture."""
    return draw(Page().picture(0, 0, 595, 842, (200, 200, 200)))


def jpeg(size: tuple[int, int], colour: tuple[int, int, int] = (90, 120, 40)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, colour).save(buffer, "JPEG", quality=95)
    return buffer.getvalue()
