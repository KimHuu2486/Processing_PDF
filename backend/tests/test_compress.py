import io
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

import pikepdf
import pytest
from pikepdf import Array, Dictionary, Name, Pdf
from PIL import Image, ImageChops, ImageStat

from tests.samples import encrypted_pdf, make_pdf, to_bytes
from tests.tool_run import run_tool, succeed


def photo(size: tuple[int, int] = (1600, 1200), mode: str = "RGB") -> Image.Image:
    """Smooth areas with some grain, so that JPEG has something to do."""
    base = Image.merge(
        "RGB",
        [
            Image.radial_gradient("L").resize(size),
            Image.linear_gradient("L").resize(size),
            Image.radial_gradient("L").rotate(90).resize(size),
        ],
    )
    grain = Image.effect_noise(size, 12).convert("RGB")
    return Image.blend(base, grain, 0.15).convert(mode)


def encode(image: Image.Image, quality: int = 95) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality)
    return buffer.getvalue()


def with_image(
    image: Image.Image, width: float = 400, data: bytes | None = None, **entries: Any
) -> bytes:
    """One page that shows a picture 400 points wide."""
    pdf = Pdf.new()
    page = pdf.add_blank_page(page_size=(595, 842))
    stream = pdf.make_stream(encode(image) if data is None else data)
    stream.Type, stream.Subtype = Name.XObject, Name.Image
    stream.Width, stream.Height = image.size
    stream.BitsPerComponent = 8
    stream.ColorSpace = {"RGB": Name.DeviceRGB, "L": Name.DeviceGray, "CMYK": Name.DeviceCMYK}[
        image.mode
    ]
    if data is None:
        stream.Filter = Name.DCTDecode
    for key, value in entries.items():
        stream[f"/{key}"] = value
    page.obj.Resources = Dictionary(XObject=Dictionary(P=stream))
    height = width * image.height / image.width
    page.obj.Contents = pdf.make_stream(b"q %f 0 0 %f 50 50 cm /P Do Q" % (width, height))
    return to_bytes(pdf)


@contextmanager
def image_of(data: bytes, password: str = "") -> Iterator[Any]:
    with pikepdf.open(io.BytesIO(data), password=password) as pdf:
        yield pdf.pages[0].obj.Resources.XObject.P


@pytest.mark.parametrize(("level", "dpi"), [("light", 200), ("balanced", 150), ("strong", 100)])
def test_large_pictures_shrink_to_what_is_seen(level: str, dpi: int) -> None:
    source = photo()
    data = with_image(source, width=300)
    report, output = succeed("compress", data, {"level": level})
    assert report["changed"] is True
    assert report["images"] == {"found": 1, "reduced": 1}
    assert report["outputBytes"] == len(output) < len(data)
    with image_of(output) as stream:
        assert int(stream.Width) == pytest.approx(300 / 72 * dpi, abs=2)
        shown = pikepdf.PdfImage(stream).as_pil_image()
    error = ImageStat.Stat(ImageChops.difference(shown, source.resize(shown.size))).mean
    assert max(error) < 6


def test_the_levels_differ() -> None:
    data = with_image(photo())
    sizes = [
        len(succeed("compress", data, {"level": x})[1]) for x in ("light", "balanced", "strong")
    ]
    assert sizes == sorted(sizes, reverse=True)
    assert len(set(sizes)) == 3


def test_the_largest_use_counts() -> None:
    with pikepdf.open(io.BytesIO(with_image(photo(), width=100))) as pdf:
        page = pdf.pages[0]
        page.contents_add(b"q 500 0 0 375 50 300 cm /P Do Q")
        data = to_bytes(pdf)
    output = succeed("compress", data)[1]
    with image_of(output) as stream:
        assert int(stream.Width) == pytest.approx(500 / 72 * 150, abs=2)


def test_pictures_in_forms_are_found() -> None:
    with pikepdf.open(io.BytesIO(with_image(photo(), width=300))) as pdf:
        page = pdf.pages[0]
        form = pdf.make_stream(page.obj.Contents.read_bytes())
        form.Type, form.Subtype = Name.XObject, Name.Form
        form.BBox, form.Resources = Array([0, 0, 595, 842]), page.obj.Resources
        form.Matrix = Array([0.5, 0, 0, 0.5, 0, 0])
        page.obj.Resources = Dictionary(XObject=Dictionary(F=form))
        page.obj.Contents = pdf.make_stream(b"/F Do")
        data = to_bytes(pdf)
    with pikepdf.open(io.BytesIO(succeed("compress", data)[1])) as pdf:
        inner = pdf.pages[0].obj.Resources.XObject.F.Resources.XObject.P
        assert int(inner.Width) == pytest.approx(150 / 72 * 150, abs=2)


@pytest.mark.parametrize(
    ("image", "entries"),
    [
        (photo(mode="CMYK"), {}),
        (photo(), {"Decode": Array([1, 0, 1, 0, 1, 0])}),
        (photo(), {"Mask": Array([0, 10, 0, 10, 0, 10])}),
        (photo(mode="L"), {"ImageMask": True}),
    ],
    ids=["cmyk", "decode", "colour-key", "mask"],
)
def test_special_pictures_stay(image: Image.Image, entries: dict[str, Any]) -> None:
    report, _ = succeed("compress", with_image(image, **entries))
    assert report["images"]["reduced"] == 0


def test_soft_masks_are_kept() -> None:
    with pikepdf.open(io.BytesIO(with_image(photo()))) as pdf:
        mask = pdf.make_stream(b"\x80" * 100)
        mask.Type, mask.Subtype = Name.XObject, Name.Image
        mask.Width, mask.Height, mask.BitsPerComponent = 10, 10, 8
        mask.ColorSpace = Name.DeviceGray
        pdf.pages[0].obj.Resources.XObject.P.SMask = mask
        plain = to_bytes(pdf)
        mask.Matte = Array([0, 0, 0])
        matte = to_bytes(pdf)
    report, output = succeed("compress", plain)
    assert report["images"]["reduced"] == 1
    with image_of(output) as stream:
        assert stream.SMask.read_bytes() == b"\x80" * 100
    # The colours were multiplied with the mask, so the sizes must stay equal.
    assert succeed("compress", matte)[0]["images"]["reduced"] == 0


def test_never_larger() -> None:
    small = with_image(photo((300, 225)), data=None)
    for data in (succeed("compress", small, {"level": "strong"})[1], make_pdf()):
        once = succeed("compress", data)[1]
        report, twice = succeed("compress", once)
        assert len(twice) <= len(once)
        if not report["changed"]:
            assert twice == once


def test_a_picture_with_too_many_pixels_is_left() -> None:
    huge = with_image(Image.new("L", (12000, 12000)), data=encode(Image.new("L", (8, 8))),
                      Filter=Name.DCTDecode)  # fmt: skip
    assert succeed("compress", huge)[0]["images"]["reduced"] == 0


def test_options_and_password() -> None:
    assert run_tool("compress", encrypted_pdf(user="pw"))[0].error == "encrypted-pdf"
    assert succeed("compress", encrypted_pdf(user="pw"), password="pw")[0]["encrypted"] is True


def test_pictures_in_protected_files() -> None:
    with pikepdf.open(io.BytesIO(with_image(photo(), width=300))) as pdf:
        buffer = io.BytesIO()
        pdf.save(buffer, encryption=pikepdf.Encryption(user="pw", owner="pw"))
    report, output = succeed("compress", buffer.getvalue(), password="pw")
    assert report["images"]["reduced"] == 1
    with image_of(output, "pw") as stream:
        assert pikepdf.PdfImage(stream).as_pil_image().size == (
            int(stream.Width),
            int(stream.Height),
        )


def test_uncompressed_pictures() -> None:
    image = photo((800, 600))
    report, output = succeed("compress", with_image(image, width=300, data=image.tobytes()))
    assert report["images"]["reduced"] == 1
    with image_of(output) as stream:
        shown = pikepdf.PdfImage(stream).as_pil_image()
    assert max(ImageStat.Stat(ImageChops.difference(shown, image.resize(shown.size))).mean) < 6
