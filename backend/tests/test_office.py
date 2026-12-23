"""The conversions with the real LibreOffice."""

import http.server
import subprocess
import sys
import threading
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

from app import office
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


def convert_carelessly(tmp_path: Path, data: bytes, kind: str) -> bytes:
    """LibreOffice alone, with a profile that trusts every place."""
    profile = tmp_path / "lax"
    (profile / "user").mkdir(parents=True)
    (profile / "user" / "registrymodifications.xcu").write_text(LAX)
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
