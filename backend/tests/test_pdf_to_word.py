import io
import zipfile
from typing import Any

import docx
import pytest

from tests import office_samples, pdf_view
from tests.page_samples import Page, draw, scan
from tests.samples import encrypted_pdf
from tests.tool_run import run_tool, succeed

PROSE = [
    "The first line of this paragraph fills the whole width of the column and",
    "continues on the second line, which is also long enough to reach the end",
    "and stops here.",
]


def convert(data: bytes, password: str | None = None) -> tuple[Any, dict[str, Any]]:
    report, output = succeed("pdf-to-word", data, password=password)
    return docx.Document(io.BytesIO(output)), report


def texts(document: Any) -> list[str]:
    return [item.text for item in document.paragraphs if item.text]


def test_lines_become_paragraphs() -> None:
    page = Page().lines(72, 72, *PROSE).lines(72, 72 + 60, *PROSE)
    document, report = convert(draw(page))
    assert texts(document) == [" ".join(PROSE)] * 2
    assert report["pages"] == 1


def test_a_short_line_ends_its_paragraph() -> None:
    page = Page().lines(72, 72, PROSE[0], "short.", PROSE[1], "short again.")
    assert texts(convert(draw(page))[0]) == [f"{PROSE[0]} short.", f"{PROSE[1]} short again."]


def test_a_divided_word_is_joined() -> None:
    first = PROSE[0][: PROSE[0].rindex(" ")] + " remark-"
    page = Page().lines(72, 72, first, "able " + PROSE[1], "end.")
    assert "remarkable" in texts(convert(draw(page))[0])[0]


def test_bold_and_italic() -> None:
    page = Page().text(72, 72, "plain").text(105, 72, "strong", font="bold")
    page.text(145, 72, "leaning", font="italic").text(190, 72, "both", font="both")
    paragraph = convert(draw(page))[0].paragraphs[0]
    assert paragraph.text == "plain strong leaning both"
    found = {r.text.strip(): (bool(r.bold), bool(r.italic)) for r in paragraph.runs}
    assert found == {
        "plain": (False, False),
        "strong": (True, False),
        "leaning": (False, True),
        "both": (True, True),
    }


def test_headings_by_size() -> None:
    page = Page().text(72, 60, "Title", 24).text(72, 110, "Section", 16)
    page.lines(72, 150, *PROSE)
    document, _ = convert(draw(page))
    styles = {item.text: item.style.name for item in document.paragraphs if item.text}
    assert styles["Title"] == "Heading 1"
    assert styles["Section"] == "Heading 2"
    assert styles[" ".join(PROSE)] == "Normal"


def test_two_columns_are_read_one_after_the_other() -> None:
    left = [f"left column line {i} with words" for i in range(8)]
    right = [f"right column line {i} of words" for i in range(8)]
    page = Page().text(72, 40, "A heading across both of the columns of this page", 20)
    page.lines(72, 100, *left).lines(320, 100, *right)
    page.text(72, 260, "One more line below that runs across both of the columns again.")
    joined = " ".join(texts(convert(draw(page))[0]))
    order = [joined.index(text) for text in ("A heading", *left, *right, "One more")]
    assert order == sorted(order)


def test_labels_and_values_stay_in_rows() -> None:
    page = Page()
    for index, (label, value) in enumerate([("Name", "Ann"), ("Age", "41"), ("City", "Hue")] * 2):
        page.text(72, 72 + index * 20, label).text(250, 72 + index * 20, value)
    assert texts(convert(draw(page))[0])[:3] == ["Name\tAnn", "Age\t41", "City\tHue"]


def test_tables_become_tables_in_their_place() -> None:
    rows = [["Item", "Price"], ["Pen", "12"], ["Ink", ""]]
    page = Page().text(72, 60, "Before").grid(72, 100, rows).text(72, 200, "After")
    document, report = convert(draw(page))
    assert report["tables"] == 1
    assert [[cell.text for cell in row.cells] for row in document.tables[0].rows] == rows
    order = [item.tag.rpartition("}")[2] for item in document.element.body][:3]
    assert order == ["p", "tbl", "p"]
    assert texts(document) == ["Before", "After"]


def test_pictures_keep_their_size_and_place() -> None:
    page = Page().text(72, 60, "Before").picture(72, 100, 144, 72, (0, 0, 255))
    page.text(72, 200, "After")
    document, report = convert(draw(page))
    assert report["pictures"] == 1
    shape = document.inline_shapes[0]
    assert (round(shape.width.pt), round(shape.height.pt)) == (144, 72)


def test_bullets_become_a_list() -> None:
    page = Page().lines(72, 72, "\u2022 first", "\u2022 second")
    document, _ = convert(draw(page))
    assert [(p.text, p.style.name) for p in document.paragraphs if p.text] == [
        ("first", "List Bullet"),
        ("second", "List Bullet"),
    ]


def test_every_page_starts_on_a_new_page() -> None:
    document, _ = convert(draw(Page().text(72, 72, "one"), Page().text(72, 72, "two")))
    assert document.element.body.xml.count('w:type="page"') == 1
    assert texts(document)[0].strip() == "one"


def test_a_scan_has_its_own_error() -> None:
    assert run_tool("pdf-to-word", scan())[0].error == "no-text-found"


def test_a_scanned_page_among_others_stays_as_a_picture() -> None:
    pages = Page().text(72, 72, "text"), Page().picture(0, 0, 595, 842, (200, 200, 200))
    document, report = convert(draw(*pages))
    assert report["pagesWithoutText"] == [2]
    assert len(document.inline_shapes) == 1


def test_protected_input() -> None:
    data = encrypted_pdf(user="pw")
    assert run_tool("pdf-to-word", data)[0].error == "encrypted-pdf"
    assert "Visible page 1" in " ".join(texts(convert(data, "pw")[0]))


def test_page_limit() -> None:
    outcome = run_tool("pdf-to-word", draw(*[Page().text(9, 9, "x")] * 31))[0]
    assert (outcome.error, outcome.details) == ("too-many-pages", {"pages": 31, "maxPages": 30})


def test_the_file_refers_to_nothing_outside() -> None:
    output = succeed("pdf-to-word", draw(Page().text(72, 72, "x")))[1]
    with zipfile.ZipFile(io.BytesIO(output)) as archive:
        assert not any(b'"External"' in archive.read(name) for name in archive.namelist())


@pytest.mark.needs_libreoffice
@pytest.mark.parametrize("font", ["Times New Roman", "Calibri", "Arial"])
def test_vietnamese_there_and_back(font: str) -> None:
    text = office_samples.VIETNAMESE
    pdf = succeed("word-to-pdf", office_samples.word(text, text, font=font))[1]
    document, _ = convert(pdf)
    assert texts(document) == [text, text]
    again = succeed("word-to-pdf", succeed("pdf-to-word", pdf)[1])[1]
    assert pdf_view.text(again).count(text) == 2


def test_a_bullet_far_from_its_text() -> None:
    page = Page().text(72, 72, "\u2022").text(100, 72, "first")
    page.text(72, 90, "\u2022").text(100, 90, "second")
    document, _ = convert(draw(page))
    assert [(p.text, p.style.name) for p in document.paragraphs if p.text] == [
        ("first", "List Bullet"),
        ("second", "List Bullet"),
    ]


def test_symbol_font_bullets_become_real_ones() -> None:
    from app.layout import _clean

    assert _clean("\uf0b7") == "\u2022"
