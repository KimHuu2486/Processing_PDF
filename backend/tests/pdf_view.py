"""Looks at a PDF with Poppler, which no tool uses."""

import io
import subprocess
import tempfile
from pathlib import Path

from PIL import Image


def _poppler(program: str, data: bytes, *arguments: str, output: tuple[str, ...] = ("-",)) -> bytes:
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "in.pdf"
        path.write_bytes(data)
        result = subprocess.run([program, *arguments, str(path), *output], capture_output=True)
        assert result.returncode == 0, result.stderr
        return result.stdout


def text(data: bytes) -> str:
    return " ".join(_poppler("pdftotext", data, "-layout").decode().split())


def image(data: bytes, page: int = 1, dpi: int = 50) -> Image.Image:
    raw = _poppler(
        "pdftoppm", data, "-r", str(dpi), "-f", str(page), "-l", str(page), "-png", output=()
    )
    return Image.open(io.BytesIO(raw)).convert("RGB")


def share_of(data: bytes, colour: tuple[int, int, int], page: int = 1) -> float:
    """The part of a page that has nearly this colour."""
    picture = image(data, page)
    pixels = picture.tobytes()
    hits = sum(
        all(abs(pixels[i + c] - colour[c]) < 40 for c in range(3)) for i in range(0, len(pixels), 3)
    )
    return hits / (len(pixels) / 3)
