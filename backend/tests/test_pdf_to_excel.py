import io
from typing import Any

import openpyxl
import pytest

from app.numbers import read_column, read_number
from tests.page_samples import Page, draw, scan
from tests.tool_run import run_tool, succeed


def convert(data: bytes) -> tuple[Any, dict[str, Any]]:
    report, output = succeed("pdf-to-excel", data)
    return openpyxl.load_workbook(io.BytesIO(output)), report


def test_one_sheet_per_table() -> None:
    first = [["Item", "Price"], ["Pen", "12"], ["Ink", "3.5"]]
    second = [["A", "B"], ["C", "D"]]
    pages = Page().grid(72, 72, first).grid(72, 300, second), Page().grid(72, 72, second)
    book, report = convert(draw(*pages))
    assert book.sheetnames == ["Page 1 Table 1", "Page 1 Table 2", "Page 2 Table 1"]
    assert [list(row) for row in book.worksheets[0].values] == [
        ["Item", "Price"],
        ["Pen", 12],
        ["Ink", 3.5],
    ]
    assert report == {"pages": 2, "tables": 3}


@pytest.mark.parametrize("value", ["=1+2", "+1+2", "-1+2", "@SUM(A1)", "=cmd|'/c calc'!A0"])
def test_text_never_becomes_a_formula(value: str) -> None:
    book, _ = convert(draw(Page().grid(72, 72, [["a", "b"], [value, "c"]])))
    cell = book.worksheets[0]["A2"]
    assert (cell.value, cell.data_type) == (value, "s")
    assert cell.quotePrefix


def test_nothing_to_convert() -> None:
    assert run_tool("pdf-to-excel", draw(Page().text(72, 72, "x")))[0].error == "no-tables-found"
    assert run_tool("pdf-to-excel", scan())[0].error == "no-tables-found"


def test_a_box_around_text_is_not_a_table() -> None:
    page = Page().grid(72, 72, [["just a frame"]])
    assert run_tool("pdf-to-excel", draw(page))[0].error == "no-tables-found"


@pytest.mark.parametrize(
    ("text", "value"),
    [
        ("0", 0), ("12", 12), ("-7", -7), ("\u22127", -7), ("3.5", 3.5), ("3,5", 3.5),
        ("0.125", 0.125), ("1,234,567", 1234567), ("1.250.000", 1250000), ("1,234.50", 1234.5),
        ("1.234,50", 1234.5), ("1 234 567", 1234567), ("12.5%", 0.125),
    ],
)  # fmt: skip
def test_clear_numbers(text: str, value: float) -> None:
    number = read_number(text)
    assert number is not None
    assert number.value == pytest.approx(value)


@pytest.mark.parametrize(
    "text",
    ["1,234", "1.234", "0123", "+84 912 345 678", "0912 345 678", "1.2.3", "12.05.2026", "1,23,456",
     "(5)", "1e5", "12 34", "1234567890123456", "", "-", "5 kg", "1.234.56", "\u0661"],
)  # fmt: skip
def test_unclear_numbers_stay_text(text: str) -> None:
    assert read_number(text) is None


@pytest.mark.parametrize(
    ("column", "values"),
    [
        # Another value settles which separator is which.
        (["5.000.000", "450.000"], [5000000, 450000]),
        (["450,000", "1,250,000"], [450000, 1250000]),
        (["1.234", "2,5"], [1234, 2.5]),
        (["1.234", "2.5"], [1.234, 2.5]),
        (["1.234", "10 000,5"], [1234, 10000.5]),
        (["-1.234", "1.234%", "0,5"], [-1234, 12.34, 0.5]),
        # Nothing does, or two values disagree.
        (["450.000", "12"], [None, None]),
        (["450.000", "1 000 000"], [None, None]),
        (["1.234", "5,000"], [None, None]),
        (["1.234", "2,5", "2.5"], [None, None, None]),
        # Each value is clear by itself.
        (["2,5", "2.5"], [2.5, 2.5]),
        # Figures that are no number, such as codes and dates.
        (["12", "0123"], [None, None]),
        (["Date", "12", "12.05.2026"], [None, None, None]),
        # A heading, words and empty cells do not matter.
        (["01/2026", "12"], [None, 12]),
        (["Price", "12", "", "-", "n/a", "5 kg"], [None, 12, None, None, None, None]),
    ],
)
def test_a_column_is_decided_as_a_whole(column: list[str], values: list[float | None]) -> None:
    numbers = read_column(column)
    assert [number and number.value for number in numbers] == [
        None if value is None else pytest.approx(value) for value in values
    ]


def test_columns_in_the_workbook() -> None:
    rows = [["Total", "Part"], ["5.000.000", "1.234"], ["450.000", "12"]]
    sheet = convert(draw(Page().grid(72, 72, rows)))[0].worksheets[0]
    assert [list(row) for row in sheet.values] == [
        ["Total", "Part"],
        [5000000, "1.234"],
        [450000, "12"],
    ]
    assert sheet["A3"].number_format == "#,##0"
