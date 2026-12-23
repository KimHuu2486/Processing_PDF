import re
from html.parser import HTMLParser

import pytest

from tests import office_samples
from tests.page_samples import Page, draw, scan
from tests.tool_run import run_tool, succeed


class Reader(HTMLParser):
    def __init__(self, source: str) -> None:
        super().__init__()
        self.tags: list[tuple[str, dict[str, str | None]]] = []
        self.texts: list[str] = []
        self._skip = False
        self.feed(source)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.tags.append((tag, dict(attrs)))
        self._skip = tag in ("style", "title")

    def handle_data(self, data: str) -> None:
        if not self._skip and data.strip():
            self.texts.append(data.strip())


def convert(data: bytes) -> tuple[Reader, str]:
    source = succeed("pdf-to-html", data)[1].decode()
    return Reader(source), source


def test_text_at_its_place() -> None:
    page = Page().text(72, 100, "Hello <b>&amp; you").text(72, 200, "strong", 20, "bold")
    reader, _ = convert(draw(page, Page().text(10, 10, "two")))
    assert reader.texts == ["Hello <b>&amp; you", "strong", "two"]
    styles = [item["style"] or "" for tag, item in reader.tags if tag == "p"]
    assert "left:72.0pt" in styles[0]
    assert re.search(r"top:(9\d|10\d)\.", styles[0])
    assert sum("page" in (item.get("class") or "") for _, item in reader.tags) == 2


def test_nothing_is_loaded_or_run() -> None:
    page = Page().text(72, 72, "<script>alert(1)</script> http://a.example")
    page.text(72, 90, "\" onload=x style='").picture(72, 200, 100, 50, (0, 0, 255))
    reader, source = convert(draw(page))
    assert not {"script", "link", "iframe", "a", "base", "form"} & {tag for tag, _ in reader.tags}
    for _, attributes in reader.tags:
        for name, value in attributes.items():
            assert not name.startswith("on")
            if name in ("src", "href"):
                assert (value or "").startswith("data:image/")
    assert "default-src 'none'" in source
    assert "url(" not in source
    assert "@import" not in source


def test_lines_of_tables_are_drawn() -> None:
    reader, _ = convert(draw(Page().grid(72, 72, [["a", "b"], ["c", "d"]])))
    assert sum(tag == "i" for tag, _ in reader.tags) >= 6
    assert reader.texts == ["a", "b", "c", "d"]


def test_a_scan_stays_a_picture() -> None:
    outcome, output = run_tool("pdf-to-html", scan())
    assert outcome.report == {"pages": 1, "pictures": 1, "pagesWithoutText": [1]}
    assert b"data:image/" in output


@pytest.mark.needs_libreoffice
def test_vietnamese() -> None:
    text = office_samples.VIETNAMESE
    pdf = succeed("word-to-pdf", office_samples.word(text, font="Arial"))[1]
    assert text in " ".join(convert(pdf)[0].texts)
