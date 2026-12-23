import time
from pathlib import Path
from types import SimpleNamespace

import pytest

from app import layout
from tests.page_samples import Page, draw


def read(tmp_path: Path, page: Page) -> layout.PageLayout:
    path = tmp_path / "in.pdf"
    path.write_bytes(draw(page))
    with layout.open_pages(SimpleNamespace(input_path=path, password=None)) as pdf:  # type: ignore[arg-type]
        return layout.read_page(pdf, 0)


@pytest.mark.parametrize("shift", [0, 0.4, 0.9])
def test_letters_drawn_twice_are_read_once(tmp_path: Path, shift: float) -> None:
    """Some programs make text bold like this."""
    page = Page().text(72.3, 72.3, "Hello all").text(72.3 + shift, 72.3, "Hello all")
    assert [line.text for line in read(tmp_path, page).lines] == ["Hello all"]


def test_equal_neighbours_stay(tmp_path: Path) -> None:
    page = Page().text(72, 72, "fill 1111 miii", 6)
    assert [line.text for line in read(tmp_path, page).lines] == ["fill 1111 miii"]


def test_the_time_grows_with_the_text_and_not_faster(tmp_path: Path) -> None:
    def seconds(rows: int) -> float:
        page = Page(595, 40 + rows * 14)
        page.lines(40, 20, *["some words of text that fill a line " * 2] * rows)
        started = time.process_time()
        read(tmp_path, page)
        return time.process_time() - started

    seconds(10)
    assert seconds(320) < 10 * seconds(80)
