"""Reads numbers from the text of a table, only where there is one way to read them."""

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


def read_number(text: str) -> Number | None:
    """``1,234`` and ``1.234`` stay text: they mean different numbers in different countries."""
    text = text.strip()
    if not text.isascii() and any(c.isdigit() and not c.isascii() for c in text):
        return None
    negative = text[:1] in _MINUS and len(text) > 1
    body = text[1:] if negative else text
    percent = body.endswith("%")
    if percent:
        body = body[:-1].rstrip()

    if match := _PLAIN.fullmatch(body):
        whole, separator, decimals = match[1], match[2], match[3] or ""
        if separator and len(decimals) == 3 and whole != "0" and len(whole) <= 3:
            return None
        grouped = False
    elif match := _GROUPED.fullmatch(body):
        decimals = match[3] or ""
        head = body[: match.start(2)] if match[2] else body
        if match[2] == match[1] or (not match[2] and head.count(match[1]) < 2):
            return None
        whole, grouped = re.sub(r"\D", "", head), True
    else:
        return None
    if len(whole + decimals) > _MAX_DIGITS:
        return None

    value: int | float = float(f"{whole}.{decimals}") if decimals else int(whole)
    places = len(decimals)
    if percent:
        value = round(value / 100, places + 2)
    form = ("#,##0" if grouped else "0") + ("." + "0" * places if places else "")
    return Number(-value if negative else value, form + ("%" if percent else ""))
