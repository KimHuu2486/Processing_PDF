"""Reads numbers from the text of a table, only where there is one way to read them.

``1,234`` and ``1.234`` mean different numbers in different countries. Other
values of the same column can settle which one is meant.
"""

import re
from dataclasses import dataclass

_MINUS = "-\u2212"
_PLAIN = re.compile(r"(0|[1-9]\d*)(?:([.,])(\d+))?")
_GROUPED = re.compile(r"[1-9]\d{0,2}(?:([.,' \u00a0\u202f])\d{3})(?:\1\d{3})*(?:([.,])(\d+))?")
_MAX_DIGITS = 15
"""Spreadsheets keep no more. Longer ones are account or card numbers anyway."""


@dataclass(frozen=True)
class Number:
    value: int | float
    format: str
    decimal: str = ""
    """The decimal separator, where the text shows which one it is."""


_FIGURES = re.compile(r"[\d.,'()/:%+\-\u2212\s]*\d[\d.,'()/:%+\-\u2212\s]*")


def read_column(texts: list[str]) -> list[Number | None]:
    """Numbers for a whole column. It never becomes a mixture of numbers and figures
    that stayed text, except for a heading in the first row."""
    numbers = [read_number(text) for text in texts]
    settled = {number.decimal for number in numbers if number and number.decimal}
    if len(settled) == 1:
        decimal = settled.pop()
        numbers = [read_number(text, decimal) for text in texts]
    for index, (text, number) in enumerate(zip(texts, numbers, strict=True)):
        heading = index == 0 and not _is_ambiguous(text)
        if number is None and not heading and _FIGURES.fullmatch(text):
            return [None] * len(texts)
    return numbers


def _is_ambiguous(text: str) -> bool:
    return read_number(text) is None and read_number(text, ".") is not None


def read_number(text: str, decimal: str | None = None) -> Number | None:
    """``1,234`` and ``1.234`` are read only when the decimal separator is given."""
    text = text.strip()
    if not text.isascii() and any(c.isdigit() and not c.isascii() for c in text):
        return None
    negative = text[:1] in _MINUS and len(text) > 1
    body = text[1:] if negative else text
    percent = body.endswith("%")
    if percent:
        body = body[:-1].rstrip()

    known = ""
    if match := _PLAIN.fullmatch(body):
        whole, separator, decimals = match[1], match[2], match[3] or ""
        grouped = False
        if separator and len(decimals) == 3 and whole != "0" and len(whole) <= 3:
            if decimal is None:
                return None
            if separator != decimal:
                whole, decimals, grouped = whole + decimals, "", True
        elif separator:
            known = separator
    elif match := _GROUPED.fullmatch(body):
        decimals = match[3] or ""
        head = body[: match.start(2)] if match[2] else body
        if match[2] == match[1] or (not match[2] and head.count(match[1]) < 2):
            return None
        whole, grouped = re.sub(r"\D", "", head), True
        known = match[2] or {".": ",", ",": "."}.get(match[1], "")
    else:
        return None
    if len(whole + decimals) > _MAX_DIGITS:
        return None

    value: int | float = float(f"{whole}.{decimals}") if decimals else int(whole)
    places = len(decimals)
    if percent:
        value = round(value / 100, places + 2)
    form = ("#,##0" if grouped else "0") + ("." + "0" * places if places else "")
    return Number(-value if negative else value, form + ("%" if percent else ""), known)
