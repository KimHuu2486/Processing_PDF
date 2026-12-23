import io
import random

import pikepdf
import pypdfium2
import pytest
from pikepdf import Array, Dictionary, Name
from PIL import Image, ImageChops

from tests.page_samples import Page, draw
from tests.samples import encrypted_pdf, to_bytes
from tests.tool_run import run_tool, succeed

WORDS = ("the", "quick", "brown", "fox", "jumps", "over", "lazy", "dog", "walks", "along", "river")


def text_page(seed: int = 1, size: tuple[float, float] = (595, 842)) -> Page:
    chance = random.Random(seed)
    page = Page(*size)
    for row in range(int(size[1] - 160) // 16):
        words = " ".join(chance.choice(WORDS) for _ in range(int(size[0] // 50)))
        page.text(72, 72 + row * 16, words)
    return page


def turn(data: bytes, *angles: float) -> bytes:
    """Rotate the content of pages counterclockwise, by degrees."""
    with pikepdf.open(io.BytesIO(data)) as pdf:
        for page, angle in zip(pdf.pages, angles, strict=True):
            width, height = (float(n) for n in page.mediabox[2:])
            matrix = (
                pikepdf.Matrix()
                .translated(width / 2, height / 2)
                .rotated(angle)
                .translated(-width / 2, -height / 2)
            )
            page.contents_add(b"q %b cm" % matrix.encode(), prepend=True)
            page.contents_add(b"Q")
        return to_bytes(pdf)


def render(data: bytes, index: int = 0, dpi: int = 60) -> Image.Image:
    with pypdfium2.PdfDocument(data) as pdf:
        image: Image.Image = pdf[index].render(scale=dpi / 72).to_pil().convert("L")
        return image


def scan(angle: float, noise: int = 4000) -> bytes:
    """A picture of a turned page with specks and a dark edge."""
    image = render(turn(draw(text_page()), angle), dpi=150)
    chance = random.Random(7)
    for _ in range(noise):
        image.putpixel((chance.randrange(image.width), chance.randrange(image.height)), 0)
    image.paste(40, (0, 0, 12, image.height))
    page = Page()
    page.picture(0, 0, 595, 842, (0, 0, 0))
    page.pictures[0] = image.convert("RGB")
    return draw(page)


def difference(first: Image.Image, second: Image.Image) -> float:
    histogram = ImageChops.difference(first, second).histogram()
    return sum(histogram[100:]) / sum(histogram)


@pytest.mark.parametrize("angle", [0.5, 2.3, -1.15, 6.4, -9.5])
def test_text(angle: float) -> None:
    straight = draw(text_page())
    report, output = succeed("deskew", turn(straight, angle))
    assert report["pages"] == [{"page": 1, "angle": pytest.approx(angle, abs=0.1), "changed": True}]
    assert difference(render(output), render(straight)) < 0.03


@pytest.mark.parametrize("angle", [1.7, -3.2])
def test_noisy_scan(angle: float) -> None:
    report, _ = succeed("deskew", scan(angle))
    assert report["pages"][0]["angle"] == pytest.approx(angle, abs=0.1)
    assert report["pages"][0]["changed"] is True


def test_straight_pages_stay_as_they_are() -> None:
    data = draw(text_page(), text_page(2))
    report, output = succeed("deskew", data)
    assert report["changed"] is False
    assert output == data


def test_only_skewed_pages_change() -> None:
    data = turn(draw(text_page(), text_page(2)), 0, 3)
    report, output = succeed("deskew", data)
    assert [item["changed"] for item in report["pages"]] == [False, True]
    with pikepdf.open(io.BytesIO(data)) as old, pikepdf.open(io.BytesIO(output)) as new:
        first = [
            b"".join(part.read_bytes() for part in pdf.pages[0].obj.Contents) for pdf in (old, new)
        ]
    assert first[0] == first[1]


@pytest.mark.parametrize("rotate", [90, 180, 270])
def test_turned_pages(rotate: int) -> None:
    size = (842, 595) if rotate != 180 else (595, 842)
    upright = text_page(size=size)
    with pikepdf.open(io.BytesIO(draw(upright))) as pdf:
        width, height = size
        page = pdf.pages[0]
        # The content lies on its side and /Rotate sets it upright.
        middle = pikepdf.Matrix().translated(width / 2, height / 2)
        page.contents_add(
            b"q %b cm" % middle.rotated(rotate).translated(-width / 2, -height / 2).encode(),
            prepend=True,
        )
        page.contents_add(b"Q")
        if rotate != 180:
            x, y = (width - height) / 2, (height - width) / 2
            page.obj.MediaBox = Array([x, y, x + height, y + width])
        page.obj.Rotate = rotate
        with_rotation = to_bytes(pdf)
    data = turn_visible(with_rotation, 2.0)
    report, output = succeed("deskew", data)
    assert report["pages"][0]["angle"] == pytest.approx(2.0, abs=0.1)
    assert difference(render(output), render(with_rotation)) < 0.03


def turn_visible(data: bytes, angle: float) -> bytes:
    with pikepdf.open(io.BytesIO(data)) as pdf:
        page = pdf.pages[0]
        x0, y0, x1, y1 = (float(n) for n in page.mediabox)
        matrix = pikepdf.Matrix().translated((x0 + x1) / 2, (y0 + y1) / 2).rotated(angle)
        matrix = matrix.translated(-(x0 + x1) / 2, -(y0 + y1) / 2)
        page.contents_add(b"q %b cm" % matrix.encode(), prepend=True)
        page.contents_add(b"Q")
        return to_bytes(pdf)


def test_pages_without_lines_stay() -> None:
    chance = random.Random(3)
    dots = Page()
    for _ in range(200):
        dots.text(chance.uniform(20, 550), chance.uniform(20, 800), "o")
    data = draw(Page(), Page().picture(100, 100, 300, 300, (9, 9, 9)), dots)
    report, output = succeed("deskew", data)
    assert [item["changed"] for item in report["pages"]] == [False] * 3
    assert output == data


def test_links_move_with_the_text() -> None:
    with pikepdf.open(io.BytesIO(turn(draw(text_page()), 5))) as pdf:
        pdf.pages[0].obj.Annots = Array(
            [Dictionary(Type=Name.Annot, Subtype=Name.Link, Rect=Array([400, 700, 500, 712]))]
        )
        data = to_bytes(pdf)
    with pikepdf.open(io.BytesIO(succeed("deskew", data)[1])) as pdf:
        x0, y0, x1, y1 = (float(n) for n in pdf.pages[0].obj.Annots[0].Rect)
    # The middle, (450, 706), turned by -5 degrees around (297.5, 421).
    assert ((x0 + x1) / 2, (y0 + y1) / 2) == pytest.approx((474.3, 691.4), abs=1)
    assert (x1 - x0, y1 - y0) == pytest.approx((100, 12), abs=0.1)


def test_protected_and_too_long() -> None:
    assert run_tool("deskew", encrypted_pdf(user="pw"))[0].error == "encrypted-pdf"
    assert succeed("deskew", encrypted_pdf(user="pw"), password="pw")[0]["changed"] is False
    outcome = run_tool("deskew", draw(*[Page()] * 31))[0]
    assert outcome.error == "too-many-pages"
