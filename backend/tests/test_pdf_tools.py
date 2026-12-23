"""Repair, optimize and linearize."""

import io
import re

import pikepdf
import pytest
from pikepdf import Array, Dictionary, Name

from tests.inspect_pdf import page_texts
from tests.samples import encrypted_pdf, make_pdf, new_pdf, page_text, to_bytes
from tests.tool_run import TOOLS, run_tool, succeed

PDF_TOOLS = ["repair", "optimize", "linearize", "sanitize"]


def problems(data: bytes) -> list[str]:
    with pikepdf.open(io.BytesIO(data)) as pdf:
        return [*pdf.check_pdf_syntax(), *map(str, pdf.get_warnings())]


def signed_pdf() -> bytes:
    pdf = new_pdf(1)
    signature = Dictionary(
        Type=Name.Sig, Filter=Name("/Adobe.PPKLite"), Contents=b"\x30\x82", Name="Signer Person"
    )
    field = pdf.make_indirect(
        Dictionary(
            Type=Name.Annot, Subtype=Name.Widget, FT=Name.Sig, T="Signature1",
            V=pdf.make_indirect(signature), Rect=[0, 0, 0, 0],
        )
    )  # fmt: skip
    pdf.pages[0].obj.Annots = Array([field])
    pdf.Root.AcroForm = Dictionary(Fields=Array([field]), SigFlags=3)
    return to_bytes(pdf)


def test_the_four_tools_are_declared() -> None:
    assert {TOOLS.tools[item].capabilities for item in PDF_TOOLS} == {(12,), (13,), (16,), (54,)}


@pytest.mark.parametrize("tool", PDF_TOOLS)
def test_every_tool_keeps_pages_and_text(tool: str) -> None:
    _, output = succeed(tool, make_pdf(3, repeat=40))
    assert problems(output) == []
    texts = page_texts(output)
    assert [f"Visible page {n}" in text for n, text in enumerate(texts, 1)] == [True] * 3


@pytest.mark.parametrize("tool", PDF_TOOLS)
def test_encryption_is_kept(tool: str) -> None:
    data = encrypted_pdf(user="open-sesame")
    report, output = succeed(tool, data, password="open-sesame")
    assert report["encrypted"] is True
    with pytest.raises(pikepdf.PasswordError):
        pikepdf.open(io.BytesIO(output))
    with pikepdf.open(io.BytesIO(output), password="open-sesame") as pdf:
        assert pdf.allow.extract is False
        assert pdf.encryption.R == 6
    assert "Visible page 1" in page_texts(output, "open-sesame")[0]


@pytest.mark.parametrize("tool", PDF_TOOLS)
def test_owner_restrictions_are_not_removed_silently(tool: str) -> None:
    _, output = succeed(tool, encrypted_pdf(user=""))
    with pikepdf.open(io.BytesIO(output)) as pdf:
        assert pdf.is_encrypted
        assert pdf.allow.extract is False


@pytest.mark.parametrize("tool", PDF_TOOLS)
def test_wrong_and_missing_passwords(tool: str) -> None:
    data = encrypted_pdf(user="open-sesame")
    assert run_tool(tool, data)[0].error == "encrypted-pdf"
    assert run_tool(tool, data, password="nope")[0].error == "wrong-password"


@pytest.mark.parametrize("tool", PDF_TOOLS)
def test_hopeless_files_and_page_limits(tool: str) -> None:
    assert run_tool(tool, b"%PDF-1.7\n" + b"garbage" * 99)[0].error == "corrupt-file"
    assert run_tool(tool, make_pdf(101))[0].error == "too-many-pages"


@pytest.mark.parametrize("tool", ["repair", "linearize"])
def test_signed_files_are_reported(tool: str) -> None:
    assert succeed(tool, signed_pdf())[0]["signaturesInvalidated"] is True
    assert succeed(tool, make_pdf(1))[0]["signaturesInvalidated"] is False


# Repair


def test_repair_of_a_healthy_file() -> None:
    report, _ = succeed("repair", make_pdf(2))
    assert report["damageFound"] is False
    assert report["pages"] == 2
    assert report["lostPages"] == 0
    assert report["emptyPages"] == []


def test_repair_rebuilds_a_broken_cross_reference() -> None:
    data = make_pdf(3)
    broken = data[: data.rindex(b"startxref")] + b"startxref\n99999\n%%EOF"
    assert problems(broken)
    report, output = succeed("repair", broken)
    assert report["damageFound"] is True
    assert report["pages"] == 3
    assert problems(output) == []
    assert "Visible page 3" in page_texts(output)[2]


def test_repair_of_a_truncated_file_names_the_empty_pages() -> None:
    data = make_pdf(5, repeat=200)
    # Cut inside the content of the fourth page.
    offsets = [match.start() for match in re.finditer(rb"\nstream\n", data)]
    report, output = succeed("repair", data[: offsets[3] + 20])
    assert report["damageFound"] is True
    assert report["pages"] == 5
    assert 5 in report["emptyPages"]
    assert set(report["emptyPages"]) <= {4, 5}
    # The point of the tool: the result opens without complaints.
    assert problems(output) == []
    assert "Visible page 3" in page_texts(output)[2]


def test_repair_salvages_the_start_of_a_damaged_stream() -> None:
    pdf = new_pdf(2)
    lines = b"".join(b"BT /F1 9 Tf 50 %d Td (Line %d) Tj ET\n" % (n % 700, n) for n in range(4000))
    pdf.pages[0].obj.Contents = pdf.make_stream(lines)
    data = to_bytes(pdf)
    start = data.index(b"stream\n", data.index(b"/FlateDecode")) + 7
    middle = start + 6000
    broken = data[:middle] + b"\x00\xff\x13\x37" * 8 + data[middle + 32 :]
    report, output = succeed("repair", broken)
    assert report["damagedStreams"] == 1
    assert report["damagedPages"] == [1]
    text = page_texts(output)
    assert "Line 100" in text[0]
    assert "Line 3999" not in text[0]
    assert "Visible page 2" in text[1]
    assert problems(output) == []


def test_repair_rebuilds_a_lost_page_tree() -> None:
    report, output = succeed("repair", make_pdf(4).replace(b"/Kids", b"/Kxds"))
    assert report["pageTreeRebuilt"] is True
    assert report["pages"] == 4
    assert "Visible page 4" in page_texts(output)[3]


def test_repair_counts_pages_that_are_gone() -> None:
    data = make_pdf(4)
    pages = [m.start() for m in re.finditer(rb"\d+ 0 obj\n<< /Contents", data)]
    broken = data[: pages[1]] + data[pages[2] :]
    report, output = succeed("repair", broken)
    assert report["lostPages"] == 1
    assert report["pages"] == 3
    assert problems(output) == []


def test_repair_enforces_the_page_limit_after_a_rebuild() -> None:
    outcome, _ = run_tool("repair", make_pdf(101).replace(b"/Kids", b"/Kxds"))
    assert outcome.error == "too-many-pages"


# Optimize


def test_optimize_makes_a_wasteful_file_smaller() -> None:
    data = make_pdf(20, repeat=100, compress_streams=False)
    report, output = succeed("optimize", data)
    assert report["changed"] is True
    assert len(output) < len(data) / 2
    assert report["inputBytes"] == len(data)
    assert report["outputBytes"] == len(output)


def test_optimize_returns_the_original_when_it_is_not_smaller() -> None:
    once = succeed("optimize", make_pdf(5, repeat=50))[1]
    report, twice = succeed("optimize", once)
    assert report["changed"] is False
    assert twice == once


def test_optimize_drops_unused_resources_only() -> None:
    pdf = new_pdf(1)
    unused = pdf.make_stream(bytes(range(256)) * 200, Type=Name.XObject, Subtype=Name.Form,
                             BBox=[0, 0, 1, 1])  # fmt: skip
    used = pdf.make_stream(b"0 0 1 1 re f", Type=Name.XObject, Subtype=Name.Form, BBox=[0, 0, 1, 1])
    pdf.pages[0].obj.Resources.XObject = Dictionary(Unused=unused, Used=used)
    pdf.pages[0].obj.Contents = pdf.make_stream(page_text(1) + b"/Used Do\n")
    with pikepdf.open(io.BytesIO(succeed("optimize", to_bytes(pdf))[1])) as result:
        assert list(result.pages[0].obj.Resources.XObject.keys()) == ["/Used"]


# Linearize


def test_linearize_for_fast_web_view() -> None:
    data = make_pdf(10, repeat=50)
    _, output = succeed("linearize", data)
    assert b"/Linearized" in output[:1024]
    with pikepdf.open(io.BytesIO(output)) as pdf:
        assert pdf.is_linearized
        assert pdf.check_linearization()


def test_linearize_reports_damage_in_the_input() -> None:
    data = make_pdf(3)
    broken = data[: data.rindex(b"startxref")] + b"startxref\n99999\n%%EOF"
    assert succeed("linearize", broken)[0]["inputDamaged"] is True
    assert succeed("linearize", data)[0]["inputDamaged"] is False
