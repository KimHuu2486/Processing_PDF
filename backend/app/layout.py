"""Finds lines, tables, pictures and the reading order of PDF pages.

A PDF only says which character is where. Everything else here is a guess from
positions and sizes. Never import this in the API process.
"""

import re
import statistics
import unicodedata
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Any, Protocol

import pdfplumber
from pdfminer.pdfexceptions import PDFException
from pdfminer.psexceptions import PSException
from pdfplumber.utils.exceptions import PdfminerException

from app.errors import ToolError
from app.tool import ToolContext

_UNREADABLE = re.compile(r"\(cid:\d+\)")
# Not allowed in XML, or without a meaning outside of the PDF.
_CONTROL = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u00ad\ud800-\udfff\ufffe\uffff]")
_BOLD = re.compile(r"bold|black|heavy|demi|[-,]bd", re.IGNORECASE)
_ITALIC = re.compile(r"italic|oblique|[-,]it\b", re.IGNORECASE)
_SERIF = re.compile(
    r"times|serif|roman|georgia|cambria|garamond|minion|book|caladea", re.IGNORECASE
)
_MONO = re.compile(r"mono|courier|consol|typewriter", re.IGNORECASE)
_BULLET = re.compile("^[\u2022\u25cf\u25aa\u25e6\u2023\u2219\u00b7]\\s*")
# Bullets of the fonts Symbol and Wingdings, which have no meaning in other fonts.
_SYMBOLS = {0xF0B7: "\u2022", 0xF0A7: "\u25aa"}
_MIN_PICTURE = 6.0
_FULL_PAGE = 0.85
_MIN_GAP = 8.0

Box = tuple[float, float, float, float]


class Placed(Protocol):
    """Anything with a place, measured from the top left corner of the page."""

    x0: float
    top: float
    x1: float
    bottom: float


@dataclass
class Span:
    text: str
    size: float
    bold: bool = False
    italic: bool = False
    family: str = "sans"
    colour: str = "#000000"

    def looks_like(self, other: "Span") -> bool:
        return (self.bold, self.italic, self.family, self.colour, round(self.size)) == (
            other.bold, other.italic, other.family, other.colour, round(other.size),
        )  # fmt: skip


@dataclass
class Line:
    """Words next to each other. Words far apart are lines of their own."""

    x0: float
    top: float
    x1: float
    bottom: float
    spans: list[Span]

    @property
    def text(self) -> str:
        return "".join(span.text for span in self.spans)

    @property
    def size(self) -> float:
        return max(span.size for span in self.spans)


@dataclass
class Table:
    x0: float
    top: float
    x1: float
    bottom: float
    rows: list[list[str]]


@dataclass
class Picture:
    x0: float
    top: float
    x1: float
    bottom: float


@dataclass
class Rule:
    """A drawn line or a filled area."""

    x0: float
    top: float
    x1: float
    bottom: float
    colour: str
    filled: bool


@dataclass
class Paragraph:
    spans: list[Span]
    bullet: bool = False
    centred: bool = False

    @property
    def text(self) -> str:
        return "".join(span.text for span in self.spans)

    @property
    def size(self) -> float:
        return max((span.size for span in self.spans), default=0)


@dataclass
class PageLayout:
    number: int
    width: float
    height: float
    lines: list[Line] = field(default_factory=list)
    tables: list[Table] = field(default_factory=list)
    pictures: list[Picture] = field(default_factory=list)
    rules: list[Rule] = field(default_factory=list)
    unreadable: int = 0

    def blocks(self) -> list[Paragraph | Table | Picture]:
        """The content in reading order."""
        found: list[Paragraph | Table | Picture] = []
        for flow in _flows([*self.lines, *self.tables, *self.pictures]):
            found += _paragraphs(flow, self.width)
        return found

    def reading_order(self) -> list[Line]:
        """The lines as they are, for output that keeps their places."""
        return [line for flow in _flows(self.lines) for row in flow for line in row]


# Reading


@contextmanager
def open_pages(ctx: ToolContext) -> Iterator[Any]:
    try:
        with pdfplumber.open(ctx.input_path, password=ctx.password or "") as pdf:
            yield pdf
    except (PdfminerException, PDFException, PSException) as error:
        raise ToolError("corrupt-file") from error


def read_page(pdf: Any, index: int, *, tables: bool = True, rules: bool = False) -> PageLayout:
    page = pdf.pages[index]
    try:
        return _read(page, index + 1, tables, rules)
    finally:
        # Otherwise every character of the document stays in memory.
        page.close()


def _read(page: Any, number: int, with_tables: bool, with_rules: bool) -> PageLayout:
    left, top, right, bottom = page.bbox
    x0, y0, x1, y1 = page.cropbox
    visible = (max(left, x0), max(top, y0), min(right, x1), min(bottom, y1))
    if visible != page.bbox and visible[0] < visible[2] and visible[1] < visible[3]:
        page = page.crop(visible)
        left, top, right, bottom = visible
    layout = PageLayout(number, float(right - left), float(bottom - top))

    def place(item: Any) -> Box:
        return (
            float(item["x0"] - left), float(item["top"] - top),
            float(item["x1"] - left), float(item["bottom"] - top),
        )  # fmt: skip

    layout.unreadable = sum(bool(_UNREADABLE.match(char["text"])) for char in page.chars)
    readable = page.filter(_wanted())
    if with_tables:
        for table in readable.find_tables():
            rows = [[_clean(cell or "") for cell in row] for row in table.extract()]
            if len(rows) > 1 and len(rows[0]) > 1 and any(any(row) for row in rows):
                box = dict(zip(("x0", "top", "x1", "bottom"), table.bbox, strict=True))
                layout.tables.append(Table(*place(box), rows))
    words = readable.extract_words(
        x_tolerance_ratio=0.15, extra_attrs=["fontname", "size", "non_stroking_color"]
    )
    layout.lines = [
        line
        for line in _lines([(place(word), _span(word)) for word in words if _clean(word["text"])])
        if not any(_is_inside(line, table) for table in layout.tables)
    ]
    layout.pictures = _pictures([place(item) for item in page.images], layout)
    if with_rules:
        layout.rules = [
            Rule(*place(item), *_paint(item))
            for item in (*page.rects, *page.lines)
            if _paint(item)[0]
        ]
    return layout


def _wanted() -> Callable[[dict[str, Any]], bool]:
    """Skip characters without a meaning and second copies, which look like bold text.

    ``dedupe_chars`` of pdfplumber does the latter in quadratic time.
    """
    seen: dict[tuple[Any, ...], list[tuple[float, float]]] = {}

    def test(item: dict[str, Any]) -> bool:
        if item["object_type"] != "char":
            return True
        if _UNREADABLE.match(item["text"]):
            return False
        x, y = float(item["x0"]), float(item["top"])
        kind = (item["text"], item["fontname"], item["size"])
        column, row = int(x), int(y)
        for near in ((*kind, column + i, row + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
            if any(abs(x - a) <= 1 and abs(y - b) <= 1 for a, b in seen.get(near, ())):
                return False
        seen.setdefault((*kind, column, row), []).append((x, y))
        return True

    return test


def _clean(text: str) -> str:
    text = _CONTROL.sub("", _UNREADABLE.sub("", text)).translate(_SYMBOLS)
    return unicodedata.normalize("NFC", text)


def _span(word: dict[str, Any]) -> Span:
    font = str(word["fontname"]).rpartition("+")[2]
    family = "mono" if _MONO.search(font) else "serif" if _SERIF.search(font) else "sans"
    return Span(
        _clean(word["text"]),
        float(word["size"]),
        bool(_BOLD.search(font)),
        bool(_ITALIC.search(font)),
        family,
        _colour(word["non_stroking_color"]) or "#000000",
    )


def _colour(value: Any) -> str | None:
    """Grey, RGB or CMYK. Patterns have no single colour."""
    parts = value if isinstance(value, (tuple, list)) else (value,)
    if not parts or not all(isinstance(part, (int, float)) for part in parts):
        return None
    numbers = [min(1.0, max(0.0, float(part))) for part in parts]
    if len(numbers) == 1:
        numbers *= 3
    elif len(numbers) == 4:
        *inks, black = numbers
        numbers = [(1 - ink) * (1 - black) for ink in inks]
    elif len(numbers) != 3:
        return None
    return "#" + "".join(f"{round(number * 255):02x}" for number in numbers)


def _paint(item: Any) -> tuple[str, bool]:
    if item.get("fill"):
        return _colour(item.get("non_stroking_color")) or "", True
    return _colour(item.get("stroking_color")) or "", False


def _pictures(boxes: list[Box], layout: PageLayout) -> list[Picture]:
    found: list[Picture] = []
    for x0, top, x1, bottom in boxes:
        item = Picture(max(0, x0), max(0, top), min(layout.width, x1), min(layout.height, bottom))
        width, height = item.x1 - item.x0, item.bottom - item.top
        if width < _MIN_PICTURE or height < _MIN_PICTURE:
            continue
        # The picture under the text of a scan that has been through text recognition.
        covers = width * height > _FULL_PAGE * layout.width * layout.height
        if (covers and layout.lines) or any(_is_inside(item, other) for other in found):
            continue
        found.append(item)
    return found


def _is_inside(item: Placed, outer: Placed) -> bool:
    x, y = (item.x0 + item.x1) / 2, (item.top + item.bottom) / 2
    return outer.x0 <= x <= outer.x1 and outer.top <= y <= outer.bottom


# Lines


def _lines(words: list[tuple[Box, Span]]) -> list[Line]:
    rows: list[list[tuple[Box, Span]]] = []
    for word in sorted(words, key=lambda item: item[0][1] + item[0][3]):
        middle = (word[0][1] + word[0][3]) / 2
        box = rows[-1][0][0] if rows else None
        height = min(word[0][3] - word[0][1], box[3] - box[1]) if box else 0
        if box and abs(middle - (box[1] + box[3]) / 2) < 0.4 * height:
            rows[-1].append(word)
        else:
            rows.append([word])
    lines: list[Line] = []
    for row in rows:
        row.sort(key=lambda item: item[0][0])
        for box, span in row:
            last = lines[-1] if lines and box is not row[0][0] else None
            gap = box[0] - last.x1 if last else 0
            if last is None or gap > 1.2 * max(span.size, last.size):
                lines.append(Line(*box, [span]))
                continue
            if gap > 0.15 * span.size:
                last.spans[-1].text += " "
            if last.spans[-1].looks_like(span):
                last.spans[-1].text += span.text
            else:
                last.spans.append(span)
            last.x1 = max(last.x1, box[2])
            last.top, last.bottom = min(last.top, box[1]), max(last.bottom, box[3])
    return lines


# Reading order


def _rows(items: Sequence[Any]) -> list[list[Any]]:
    """Items beside each other, from top to bottom."""
    rows: list[list[Any]] = []
    end = 0.0
    for item in sorted(items, key=lambda item: item.top):
        if rows and item.top < end - 0.4 * (item.bottom - item.top):
            rows[-1].append(item)
            end = max(end, item.bottom)
        else:
            rows.append([item])
            end = item.bottom
    return [sorted(row, key=lambda item: item.x0) for row in rows]


Gap = tuple[float, float]


def _flows(items: Sequence[Any]) -> list[list[list[Any]]]:
    """Split into columns. Each flow is a list of rows that is read from top to bottom.

    Rows are collected as long as they leave a common strip free. If there is
    prose on both sides of the strip, it separates two columns.
    """
    flows: list[list[list[Any]]] = []
    after_columns = True
    edges = (min(item.x0 for item in items), max(item.x1 for item in items)) if items else (0, 0)

    def close(band: list[list[Any]], gaps: list[Gap]) -> None:
        nonlocal after_columns
        parts = _split(band, gaps)
        if parts:
            for part in parts:
                flows.extend(_flows(part))
        elif after_columns:
            flows.append(band)
        else:
            flows[-1].extend(band)
        after_columns = parts is not None

    band: list[list[Any]] = []
    gaps: list[Gap] = []
    for row in _rows(items):
        free = _free(row, edges)
        shared = _intersect(gaps, free) if band else free
        # A line below two columns can cross the strip and still leave a margin free.
        ends_columns = _split(band, gaps) and not _split([*band, row], shared)
        if band and (ends_columns or (not shared and (gaps or free))):
            close(band, gaps)
            band, shared = [], free
        band.append(row)
        gaps = shared
    if band:
        close(band, gaps)
    return flows


def _free(row: list[Any], edges: Gap) -> list[Gap]:
    """Strips of the region without anything in them."""
    found = []
    edge = edges[0]
    for item in row:
        found.append((edge, item.x0))
        edge = max(edge, item.x1)
    return [gap for gap in (*found, (edge, edges[1])) if gap[1] - gap[0] > _MIN_GAP]


def _intersect(first: list[Gap], second: list[Gap]) -> list[Gap]:
    pairs = ((max(a[0], b[0]), min(a[1], b[1])) for a in first for b in second)
    return [gap for gap in pairs if gap[1] - gap[0] > _MIN_GAP]


def _split(band: list[list[Any]], gaps: list[Gap]) -> tuple[list[Any], list[Any]] | None:
    items = [item for row in band for item in row]
    for start, end in sorted(gaps, key=lambda gap: gap[0] - gap[1]):
        left = [item for item in items if item.x1 <= start + 0.1]
        right = [item for item in items if item.x0 >= end - 0.1]
        if _is_prose(left) and _is_prose(right):
            return left, right
    return None


def _is_prose(items: list[Any]) -> bool:
    """Not a list of labels or values, which must stay beside each other."""
    counts = [len(item.text.split()) for item in items if isinstance(item, Line)]
    return len(counts) >= 3 and statistics.median(counts) >= 3


# Paragraphs


def _paragraphs(flow: list[list[Any]], page_width: float) -> list[Paragraph | Table | Picture]:
    found: list[Paragraph | Table | Picture] = []
    lines = [item for row in flow for item in row if isinstance(item, Line)]
    last: Line | None = None
    for row in flow:
        blocks = [item for item in row if not isinstance(item, Line)]
        texts = [item for item in row if isinstance(item, Line)]
        for parts in _rows(texts) if blocks else [texts]:
            if len(parts) == 2 and not _BULLET.sub("", parts[0].text):
                bullet, text = parts
                parts = [Line(text.x0, text.top, text.x1, text.bottom, bullet.spans + text.spans)]
            if len(parts) != 1:
                if parts:
                    found.append(Paragraph(_with_tabs(parts)))
                last = None
                continue
            line = parts[0]
            paragraph = found[-1] if found else None
            if (
                last is not None
                and isinstance(paragraph, Paragraph)
                and _continues(last, line, lines)
            ):
                _join(paragraph, line)
            else:
                found.append(_start(line, page_width))
            last = line
        if blocks:
            found += blocks
            last = None
    return found


def _with_tabs(parts: list[Line]) -> list[Span]:
    spans: list[Span] = []
    for part in parts:
        if spans:
            spans[-1].text += "\t"
        spans += part.spans
    return spans


def _start(line: Line, page_width: float) -> Paragraph:
    off_centre = abs((line.x0 + line.x1) / 2 - page_width / 2)
    centred = off_centre < 0.02 * page_width and line.x0 > 0.2 * page_width
    bullet = bool(_BULLET.match(line.text))
    if bullet:
        while line.spans and _BULLET.match(line.spans[0].text):
            line.spans[0].text = _BULLET.sub("", line.spans[0].text)
            if not line.spans[0].text and len(line.spans) > 1:
                line.spans.pop(0)
    return Paragraph(list(line.spans), bullet, centred and not bullet)


def _continues(last: Line, line: Line, lines: list[Line]) -> bool:
    """Whether a line belongs to the paragraph above: its first word had no room there."""
    size = last.size
    gap = line.top - last.bottom
    if abs(line.size - size) > 0.1 * size or not -0.5 * size < gap < 0.6 * size:
        return False
    if _BULLET.match(line.text) or line.x0 - last.x0 > 4 * size:
        return False
    edge = max(item.x1 for item in lines if abs(item.size - size) <= 0.1 * size)
    first = line.text.split(None, 1)[0] if line.text.split() else ""
    width = (line.x1 - line.x0) * len(first) / max(1, len(line.text))
    return last.x1 + width + 0.25 * size > edge - 0.02 * (edge - last.x0)


def _join(paragraph: Paragraph, line: Line) -> None:
    end = paragraph.spans[-1]
    text = line.text
    if (
        len(end.text) > 1
        and end.text.endswith("-")
        and end.text[-2].isalpha()
        and text[:1].islower()
    ):
        end.text = end.text[:-1]
    elif not end.text.endswith((" ", "\u2010", "-")):
        end.text += " "
    for span in line.spans:
        if paragraph.spans[-1].looks_like(span):
            paragraph.spans[-1].text += span.text
        else:
            paragraph.spans.append(span)
