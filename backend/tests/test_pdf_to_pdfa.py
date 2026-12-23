import io

import pikepdf
import pytest

from tests import office_samples, pdf_view
from tests.page_samples import Page, draw
from tests.samples import encrypted_pdf, make_pdf
from tests.tool_run import run_tool, succeed

pytestmark = pytest.mark.needs_verapdf
TOOL = "pdf-to-pdfa"


@pytest.fixture(scope="module")
def embedded() -> bytes:
    """All fonts are inside, unlike in the files drawn by hand."""
    return succeed("word-to-pdf", office_samples.word(office_samples.VIETNAMESE, font="Arial"))[1]


def test_a_document_with_its_fonts(embedded: bytes) -> None:
    report, output = succeed(TOOL, embedded)
    assert report["standard"] == "PDF/A-2b"
    assert report["asPictures"] is False
    assert office_samples.VIETNAMESE in pdf_view.text(output)
    with pikepdf.open(io.BytesIO(output)) as pdf, pdf.open_metadata() as metadata:
        assert metadata.pdfa_status == "2B"


def test_a_failure_returns_no_file_and_names_the_rules() -> None:
    outcome, output = run_tool(TOOL, make_pdf())
    assert outcome.error == "validation-failed"
    assert outcome.details == {"standard": "PDF/A-2b", "rules": ["6.2.11.4.1-1"]}
    assert output == b""


def test_pages_as_pictures() -> None:
    page = Page(400, 300).picture(50, 50, 100, 100, (0, 0, 255)).text(50, 200, "Text", 40)
    data = draw(page, Page(300, 500).picture(0, 0, 300, 500, (255, 0, 0)))
    report, output = succeed(TOOL, data, {"asPictures": True})
    assert report["asPictures"] is True
    with pikepdf.open(io.BytesIO(output)) as pdf:
        sizes = [[round(float(n)) for n in item.mediabox] for item in pdf.pages]
    assert sizes == [[0, 0, 400, 300], [0, 0, 300, 500]]
    assert pdf_view.share_of(output, (0, 0, 255)) == pytest.approx(10000 / 120000, abs=0.01)
    assert pdf_view.share_of(output, (255, 0, 0), 2) > 0.98


def test_a_protected_file_loses_its_password() -> None:
    """The standard forbids encryption."""
    data = encrypted_pdf(user="pw")
    assert run_tool(TOOL, data)[0].error == "encrypted-pdf"
    report, output = succeed(TOOL, data, {"asPictures": True}, "pw")
    assert report["encryptionRemoved"] is True
    with pikepdf.open(io.BytesIO(output)) as pdf:
        assert not pdf.is_encrypted


def test_scripts_are_removed(embedded: bytes) -> None:
    with pikepdf.open(io.BytesIO(embedded)) as pdf:
        pdf.Root.OpenAction = pikepdf.Dictionary(
            S=pikepdf.Name.JavaScript, JS=pikepdf.String("app.alert(1)")
        )
        buffer = io.BytesIO()
        pdf.save(buffer)
    outcome, output = run_tool(TOOL, buffer.getvalue())
    # Either result is right. A file with the script is not.
    assert outcome.error == "validation-failed" or b"app.alert" not in output
