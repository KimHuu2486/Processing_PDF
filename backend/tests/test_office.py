"""The conversions with the real LibreOffice."""

import ctypes
import http.server
import io
import os
import struct
import subprocess
import sys
import threading
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from openpyxl.chart import BarChart, Reference
from openpyxl.drawing.image import Image as Picture

from app import office, ooxml
from app.errors import ToolError
from app.filetypes import DOCX
from tests import office_graphics as graphics
from tests import office_samples as samples
from tests import pdf_view
from tests.conftest import BACKEND
from tests.office_samples import VIETNAMESE, edit
from tests.tool_run import run_tool, succeed

pytestmark = pytest.mark.needs_libreoffice

RED = (255, 0, 0)
BLUE = (0, 0, 255)


def test_word(tmp_path: Path) -> None:
    data = samples.word(VIETNAMESE, "second", font="Calibri", picture=samples.png(BLUE))
    report, output = succeed("word-to-pdf", data)
    assert report == {"pages": 1, "removed": {}}
    assert VIETNAMESE in pdf_view.text(output)
    assert pdf_view.share_of(output, BLUE) > 0.005


@pytest.mark.parametrize(
    "font", ["Cambria", "Calibri", "Arial", "Times New Roman", "Courier New", "Unknown Font"]
)
def test_vietnamese_text_is_complete_in_common_fonts(font: str) -> None:
    text = "Tiếng Việt: đường phố, nghĩa vụ, cửa sổ, ẵ ẫ ỡ ữ ỷ ỹ Ộ Ợ"
    output = succeed("word-to-pdf", samples.word(text, font=font))[1]
    assert text in pdf_view.text(output)


def test_excel_shows_values() -> None:
    def widen(_: object, sheet: Any) -> None:
        sheet.column_dimensions["A"].width = 30

    data = samples.excel([["Tên", "Số"], ["Đỗ Thị Hường", 1234.5], ["Tổng", "=B2*2"]], widen)
    report, output = succeed("excel-to-pdf", data)
    text = pdf_view.text(output)
    assert "Đỗ Thị Hường 1234.5" in text
    assert "Tổng 2469" in text
    assert report["pages"] == 1


def test_fit_to_width_puts_all_columns_on_one_page() -> None:
    data = samples.excel([[f"column {i}" for i in range(30)]])
    assert succeed("excel-to-pdf", data)[0]["pages"] > 1
    report, output = succeed("excel-to-pdf", data, {"fitToWidth": True})
    assert report["pages"] == 1
    assert "column 29" in pdf_view.text(output)


def test_powerpoint() -> None:
    data = samples.powerpoint("Trường học", "Hai", picture=samples.png(BLUE))
    report, output = succeed("powerpoint-to-pdf", data)
    assert report["pages"] == 2
    assert "Trường học" in pdf_view.text(output)
    assert pdf_view.share_of(output, BLUE, 2) > 0.02


def test_too_many_slides_are_refused_before_the_conversion() -> None:
    outcome, _ = run_tool("powerpoint-to-pdf", samples.powerpoint(*["x"] * 41))
    assert (outcome.error, outcome.details) == ("too-many-pages", {"pages": 41, "maxPages": 40})


def test_macros_are_refused() -> None:
    outcome, _ = run_tool("word-to-pdf", samples.with_macros(samples.word()))
    assert outcome.error == "active-content-blocked"


def test_a_document_without_a_readable_body_fails() -> None:
    """LibreOffice alone makes an empty page of it."""
    data = edit(samples.word(), lambda p: p.update({"word/document.xml": b"<broken/>"}))
    assert run_tool("word-to-pdf", data)[0].error == "corrupt-file"


# Nothing outside of the document is loaded


class Trap(http.server.BaseHTTPRequestHandler):
    requests: list[str]

    def do_GET(self) -> None:
        self.requests.append(self.path)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(samples.png(RED))

    do_HEAD = do_OPTIONS = do_PROPFIND = do_GET

    def log_message(self, *_: object) -> None:
        pass


@pytest.fixture
def trap() -> Iterator[tuple[str, list[str]]]:
    """A web server that notes every request."""
    handler = type("Handler", (Trap,), {"requests": []})
    requests: list[str] = handler.requests  # type: ignore[attr-defined]
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        yield f"http://127.0.0.1:{server.server_port}/red.png", requests
        server.shutdown()


LAX = """<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting">
<prop oor:name="SecureURL" oor:op="fuse"><value><it>file:///</it><it>http://127.0.0.1</it></value>
</prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update">
<prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>"""


def convert_carelessly(tmp_path: Path, data: bytes, kind: str, settings: str = "") -> bytes:
    """LibreOffice alone, with a profile that trusts every place."""
    profile = tmp_path / "lax"
    (profile / "user").mkdir(parents=True)
    (profile / "user" / "registrymodifications.xcu").write_text(settings or LAX)
    source = tmp_path / f"careless.{kind}"
    source.write_bytes(data)
    return office.convert(source, kind, profile, tmp_path).read_bytes()


CASES = [
    ("docx", "word-to-pdf", samples.word),
    ("pptx", "powerpoint-to-pdf", samples.powerpoint),
]


@pytest.mark.parametrize(("kind", "tool", "make"), CASES)
def test_linked_local_pictures(tmp_path: Path, kind: str, tool: str, make: object) -> None:
    canary = tmp_path / "canary.png"
    canary.write_bytes(samples.png(RED))
    data = samples.link_pictures(make(picture=samples.png(BLUE)), canary.as_uri())  # type: ignore[operator]
    if kind == "docx":
        # Proves that the document works. PowerPoint links are not loaded even then.
        assert pdf_view.share_of(convert_carelessly(tmp_path, data, kind), RED) > 0.005
    report, output = succeed(tool, data)
    assert report["removed"] == {"externalReferences": 1}
    assert pdf_view.share_of(output, RED) == 0


@pytest.mark.parametrize(("kind", "tool", "make"), CASES)
def test_linked_remote_pictures(
    tmp_path: Path, trap: tuple[str, list[str]], kind: str, tool: str, make: object
) -> None:
    """LibreOffice does not load them here even with a profile that allows it."""
    address, requests = trap
    data = samples.link_pictures(make(picture=samples.png(BLUE)), address)  # type: ignore[operator]
    _, output = succeed(tool, data)
    assert requests == []
    assert pdf_view.share_of(output, RED) == 0


def test_the_profile_alone_stops_links(tmp_path: Path) -> None:
    """The second layer, without the cleaning before it."""
    canary = tmp_path / "canary.png"
    canary.write_bytes(samples.png(RED))
    data = samples.link_pictures(samples.word(picture=samples.png(BLUE)), canary.as_uri())
    source = tmp_path / "in.docx"
    source.write_bytes(data)
    office.write_profile(tmp_path / "profile", vietnamese=False)
    output = office.convert(source, "docx", tmp_path / "profile", tmp_path).read_bytes()
    assert pdf_view.share_of(output, RED) == 0


def test_the_filter_alone_stops_the_network(tmp_path: Path, trap: tuple[str, list[str]]) -> None:
    """The third layer: LibreOffice is told to open an address itself."""
    address, requests = trap
    script = (
        "import subprocess, sys; from app import sandbox;"
        "assert sys.argv[1] == 'open' or sandbox.block_network();"
        "subprocess.run(['/usr/bin/soffice', '--headless', '-env:UserInstallation=' + sys.argv[2],"
        " '--convert-to', 'pdf', '--outdir', sys.argv[3], sys.argv[4]], stdout=2)"
    )
    for mode in ("open", "blocked"):
        requests.clear()
        profile = (tmp_path / mode).as_uri()
        arguments = [sys.executable, "-c", script, mode, profile, str(tmp_path), address]
        subprocess.run(arguments, check=True, cwd=BACKEND, capture_output=True)
        assert bool(requests) == (mode == "open")


def test_formulas_and_fields_reach_nothing(tmp_path: Path, trap: tuple[str, list[str]]) -> None:
    address, requests = trap
    secret = tmp_path / "secret.txt"
    secret.write_text("SECRETCONTENT")
    book = tmp_path / "secret.xlsx"
    book.write_bytes(samples.excel([["SECRETCONTENT"]]))
    formulas = [
        f'=DDE("soffice","{book}","Sheet.A1")',
        "=cmd|'/c touch /tmp/ran'!A0",
        f'=WEBSERVICE("{address}")',
        f'=WEBSERVICE("{secret.as_uri()}")',
        f"='{book.as_uri()}'#$Sheet.A1",
        f"=INDIRECT(\"'{book.as_uri()}'#$Sheet.A1\")",
        "plain",
    ]
    text = pdf_view.text(succeed("excel-to-pdf", samples.excel([[item] for item in formulas]))[1])
    assert "plain" in text
    assert "SECRET" not in text
    for instruction in (
        f' INCLUDETEXT "{secret}" ',
        f' INCLUDEPICTURE "{address}" \\d ',
        f' DDEAUTO soffice "{book}" "Sheet.A1" ',
    ):
        output = succeed("word-to-pdf", samples.word_with_field(instruction))[1]
        assert pdf_view.text(output) == "cached result"
    assert requests == []


class OpenedFiles:
    """Names of the files in a folder that any program opens."""

    def __init__(self, folder: Path) -> None:
        self._libc = ctypes.CDLL(None)
        self._descriptor = self._libc.inotify_init1(os.O_NONBLOCK)
        opened = 0x20
        assert self._libc.inotify_add_watch(self._descriptor, bytes(folder), opened) > 0

    def names(self) -> set[str]:
        names: set[str] = set()
        try:
            data = os.read(self._descriptor, 1 << 16)
        except BlockingIOError:
            return names
        at = 0
        while at < len(data):
            size = struct.unpack_from("iIII", data, at)[3]
            names.add(data[at + 16 : at + 16 + size].rstrip(b"\0").decode())
            at += 16 + size
        return names


def test_an_address_built_by_a_formula_opens_no_file(
    tmp_path: Path, trap: tuple[str, list[str]]
) -> None:
    """The cleaning cannot see such an address, so LibreOffice has to refuse it.

    It does so even with a profile that trusts every place and always updates links.
    """
    address, requests = trap
    folder = tmp_path / "other"
    folder.mkdir()
    (folder / "book.xlsx").write_bytes(samples.excel([["SECRETCONTENT"]]))
    (folder / "list.csv").write_text("SECRETCONTENT\n")
    watch = OpenedFiles(folder)
    (folder / "list.csv").read_text()
    assert watch.names() == {"list.csv"}, "the watch must notice an ordinary read"

    places = [(f"{folder}/", "book.xlsx", "Sheet"), (f"{folder}/", "list.csv", "list")]
    places.append((address.removesuffix("red.png").replace("http:", 'ht"&"tp:'), "a.xlsx", "Sheet"))
    formulas = []
    for start, name, sheet in places:
        cell = f'INDIRECT("\'{start}["&"{name}"&"]{sheet}\'!A1")'
        formulas += [f"={cell}", f"=OFFSET({cell},0,0)", f'=VLOOKUP("*",{cell},1,0)']
    uri = folder.as_uri().replace("file:", 'fi"&"le:')
    formulas.append(f"=INDIRECT(\"'{uri}/book.xlsx'#$Sheet.A1\")")
    rows: list[list[object]] = [[text] for text in ("plain", *formulas)]
    data = samples.excel(rows)

    trusting = LAX.replace(
        "</oor:items>",
        """
<item oor:path="/org.openoffice.Office.Calc/Content/Update">
<prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Formula/Load">
<prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>""",
    )
    for output in (
        succeed("excel-to-pdf", data)[1],
        convert_carelessly(tmp_path, data, "xlsx", trusting),
    ):
        text = pdf_view.text(output)
        assert "plain" in text
        assert "SECRET" not in text
        # The code for a link that was understood, but not allowed.
        assert "Err:540" in text
    assert watch.names() == set()
    assert requests == []


def test_links_to_programs_do_not_reach_the_pdf() -> None:
    def change(parts: dict[str, bytes]) -> None:
        samples.add_relationship(
            parts, "word/_rels/document.xml.rels", "hyperlink", "file:///bin/sh",
            'TargetMode="External"',
        )  # fmt: skip

    output = succeed("word-to-pdf", edit(samples.word(), change))[1]
    assert b"/Launch" not in output
    assert b"/bin/sh" not in output


def test_nothing_of_the_server_is_in_the_pdf() -> None:
    output = succeed("word-to-pdf", samples.word_with_field(" FILENAME \\p "))[1]
    info = subprocess.run(["pdfinfo", "-"], input=output, capture_output=True).stdout
    assert b"job" not in info
    assert "/" not in pdf_view.text(output)


# What is visible on the page

TOOLS = {"docx": "word-to-pdf", "pptx": "powerpoint-to-pdf", "xlsx": "excel-to-pdf"}


@pytest.mark.parametrize("kind", TOOLS)
def test_charts_are_drawn(kind: str) -> None:
    data = graphics.sample(kind, lambda parts: graphics.add_chart(parts, kind))
    report, output = succeed(TOOLS[kind], data)
    assert report["removed"] == {}
    assert "Series0 Series1" in pdf_view.text(output)
    assert pdf_view.share_of(output, RED) > 0.005
    assert pdf_view.share_of(output, BLUE) > 0.005


@pytest.mark.parametrize("kind", TOOLS)
def test_shapes_text_boxes_and_smart_art_are_drawn(kind: str) -> None:
    def add(xml: str) -> bytes:
        return graphics.sample(kind, lambda p: graphics.insert(p, graphics.HOSTS[kind], xml))

    output = succeed(TOOLS[kind], add(graphics.shape(kind, "SHAPETEXT")))[1]
    assert "SHAPETEXT" in pdf_view.text(output)
    assert pdf_view.share_of(output, BLUE) > 0.05
    output = succeed(TOOLS[kind], add(graphics.text_box(kind, "BOXTEXT")))[1]
    assert "BOXTEXT" in pdf_view.text(output)
    data = graphics.sample(kind, lambda p: graphics.add_smart_art(p, kind, "SMARTTEXT"))
    output = succeed(TOOLS[kind], data)[1]
    assert "SMARTTEXT" in pdf_view.text(output)
    assert pdf_view.share_of(output, BLUE) > 0.05


def test_headers_and_footers_of_word_are_drawn() -> None:
    text = pdf_view.text(succeed("word-to-pdf", graphics.blank("docx"))[1])
    assert text == "HEADERTEXT FOOTERTEXT"


def test_a_linked_object_shows_its_saved_picture() -> None:
    def change(parts: dict[str, bytes]) -> None:
        graphics.add_object(parts, "docx", b"x", relationship="image", picture=True)
        parts["word/document.xml"] = parts["word/document.xml"].replace(
            b'Type="Embed"', b'Type="Link"'
        )

    output = succeed("word-to-pdf", graphics.sample("docx", change))[1]
    assert pdf_view.share_of(output, BLUE) > 0.05


def test_the_cleaning_is_what_stops_embedded_objects(tmp_path: Path) -> None:
    """LibreOffice reads the object as soon as nothing refuses it before."""

    def libraries(data: bytes) -> bytes:
        source = tmp_path / "in.docx"
        source.write_bytes(data)
        script = (
            "import sys; from pathlib import Path; from app import office;"
            "p = Path(sys.argv[1]);"
            "office.write_profile(p / 'profile', False) if not (p / 'profile').exists() else None;"
            "office.convert(p / 'in.docx', 'docx', p / 'profile', p)"
        )
        environment = os.environ | {
            "LD_DEBUG": "files",
            "LD_DEBUG_OUTPUT": str(tmp_path / "loaded"),
        }
        subprocess.run(
            [sys.executable, "-c", script, str(tmp_path)], check=True, cwd=BACKEND, env=environment
        )
        found = list(tmp_path.glob("loaded.*"))
        text = b"".join(path.read_bytes() for path in found)
        for path in found:
            path.unlink()
        return text

    book = samples.excel([["x", 1]])
    data = graphics.sample(
        "docx",
        lambda p: graphics.add_object(
            p, "docx", book, relationship="image", program="Excel.Sheet.12", picture=True
        ),
    )
    assert b"libsclo.so" not in libraries(graphics.blank("docx"))
    assert b"libsclo.so" in libraries(data)
    with pytest.raises(ToolError) as caught:
        ooxml.prepare(tmp_path / "in.docx", tmp_path / "clean.docx", DOCX)
    assert caught.value.details == {"kind": "embedded-object"}


def test_excel_headers_pictures_and_charts_of_openpyxl_are_drawn() -> None:
    def change(book: Any, sheet: Any) -> None:
        sheet.oddHeader.center.text = "HEADERTEXT"
        sheet.oddFooter.center.text = "FOOTERTEXT"
        sheet.add_image(Picture(io.BytesIO(samples.png(BLUE, (150, 150)))), "A8")
        charts = [BarChart(), BarChart()]
        for chart in charts:
            chart.add_data(Reference(sheet, min_col=1, max_col=2, min_row=1, max_row=3))
            for series in chart.series:
                series.graphicalProperties.solidFill = "FF0000"
        sheet.add_chart(charts[0], "D8")
        book.create_chartsheet("Chart").add_chart(charts[1])

    report, output = succeed("excel-to-pdf", samples.excel([[1, 2], [3, 4], [5, 6]], change))
    assert report["removed"] == {}
    text = pdf_view.text(output)
    assert "HEADERTEXT" in text
    assert "FOOTERTEXT" in text
    assert pdf_view.share_of(output, BLUE) > 0.02
    assert pdf_view.share_of(output, RED) > 0.01
    assert pdf_view.share_of(output, RED, report["pages"]) > 0.05


def test_footers_of_powerpoint_are_drawn() -> None:
    footer = (
        f'<p:sp {graphics.NAMES}><p:nvSpPr><p:cNvPr id="90" name="f"/><p:cNvSpPr/><p:nvPr>'
        '<p:ph type="ftr" idx="11"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r>'
        "<a:t>FOOTERTEXT</a:t></a:r></a:p></p:txBody></p:sp>"
    )
    data = graphics.sample("pptx", lambda p: graphics.insert(p, graphics.HOSTS["pptx"], footer))
    assert pdf_view.text(succeed("powerpoint-to-pdf", data)[1]) == "FOOTERTEXT"


@pytest.mark.parametrize(
    ("kind", "host"),
    [("docx", "word/header1.xml"), ("pptx", "ppt/slideMasters/slideMaster1.xml")],
)
def test_charts_outside_of_the_body_are_drawn(kind: str, host: str) -> None:
    data = graphics.sample(kind, lambda parts: graphics.add_chart(parts, kind, host))
    assert pdf_view.share_of(succeed(TOOLS[kind], data)[1], RED) > 0.005


def test_a_missing_equation_is_reported() -> None:
    data = graphics.sample(
        "docx", lambda p: graphics.insert(p, graphics.HOSTS["docx"], graphics.EQUATION)
    )
    report, output = succeed("word-to-pdf", data)
    assert "12345" not in pdf_view.text(output)
    assert report["removed"] == {"equations": 1}
