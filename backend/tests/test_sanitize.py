"""Every kind of hidden data gets a marker, which must be absent afterwards.

The check inflates the output without the library that wrote it.
"""

import io
from collections.abc import Callable
from typing import Any

import pikepdf
import pytest
from pikepdf import Array, Dictionary, Name, Pdf, Stream

from tests.inspect_pdf import contains, expanded, page_texts
from tests.samples import make_pdf, new_pdf, page_text, to_bytes
from tests.tool_run import run_tool, succeed

MARK = "zqMarkerqz"


def javascript(text: str = MARK) -> Dictionary:
    return Dictionary(S=Name.JavaScript, JS=text)


def annotate(pdf: Pdf, **entries: Any) -> None:
    annotation = Dictionary(Type=Name.Annot, Rect=[10, 10, 50, 50], **entries)
    pdf.pages[0].obj.Annots = Array([pdf.make_indirect(annotation)])


def embedded(pdf: Pdf) -> Dictionary:
    stream = pdf.make_stream(MARK.encode() * 3, Type=Name.EmbeddedFile)
    return Dictionary(Type=Name.Filespec, F=f"{MARK}.txt", UF=f"{MARK}.txt",
                      EF=Dictionary(F=stream))  # fmt: skip


def named_javascript(pdf: Pdf) -> None:
    script = pdf.make_stream(f"app.alert('{MARK}')".encode())
    action = Dictionary(S=Name.JavaScript, JS=script)
    pdf.Root.Names = Dictionary(JavaScript=Dictionary(Names=Array(["a", action])))


def open_action(pdf: Pdf) -> None:
    pdf.Root.OpenAction = javascript()


def additional_actions(pdf: Pdf) -> None:
    pdf.Root.AA = Dictionary(WC=javascript())
    pdf.pages[0].obj.AA = Dictionary(O=javascript())


def annotation_javascript(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Link, A=javascript())


def chained_action(pdf: Pdf) -> None:
    first = Dictionary(S=Name.URI, URI="https://example.org/", Next=Array([javascript()]))
    annotate(pdf, Subtype=Name.Link, A=first)


def launch_action(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.Launch, F=f"{MARK}.exe"))


def submit_action(pdf: Pdf) -> None:
    target = Dictionary(FS=Name.URL, F=f"https://{MARK}.example/")
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.SubmitForm, F=target))


def remote_goto(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.GoToR, F=f"{MARK}.pdf", D=[0, Name.Fit]))


def script_uri(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.URI, URI=f"javascript:{MARK}"))


def unc_uri(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.URI, URI=f"file://{MARK}/share"))


def outline_action(pdf: Pdf) -> None:
    item = pdf.make_indirect(Dictionary(Title="Chapter", A=javascript()))
    root = pdf.make_indirect(Dictionary(Type=Name.Outlines, First=item, Last=item, Count=1))
    item.Parent = root
    pdf.Root.Outlines = root


def field_action(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Widget, FT=Name.Tx, T="name", AA=Dictionary(K=javascript()))
    field = pdf.pages[0].obj.Annots[0]
    pdf.Root.AcroForm = Dictionary(Fields=Array([field]))


def embedded_files(pdf: Pdf) -> None:
    names = Dictionary(Names=Array([MARK, pdf.make_indirect(embedded(pdf))]))
    pdf.Root.Names = Dictionary(EmbeddedFiles=names)


def associated_files(pdf: Pdf) -> None:
    pdf.Root.AF = Array([embedded(pdf)])
    pdf.pages[0].obj.AF = Array([embedded(pdf)])


def file_annotation(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.FileAttachment, FS=embedded(pdf), Contents=MARK)


def portfolio(pdf: Pdf) -> None:
    pdf.Root.Collection = Dictionary(Type=Name.Collection, D=MARK)


def rich_media(pdf: Pdf) -> None:
    assets = Dictionary(Names=Array([MARK, embedded(pdf)]))
    annotate(pdf, Subtype=Name.RichMedia, RichMediaContent=Dictionary(Assets=assets))


def three_d(pdf: Pdf) -> None:
    script = pdf.make_stream(MARK.encode())
    data = pdf.make_stream(MARK.encode(), OnInstantiate=script)
    annotate(pdf, Subtype=Name("/3D"), **{"3DD": data})


def xfa(pdf: Pdf) -> None:
    packet = pdf.make_stream(f"<xdp><script>{MARK}</script></xdp>".encode())
    pdf.Root.AcroForm = Dictionary(Fields=Array(), XFA=Array(["template", packet]))
    pdf.Root.NeedsRendering = True


def document_info(pdf: Pdf) -> None:
    pdf.docinfo[Name.Author] = MARK
    pdf.docinfo[Name("/Custom")] = "Vi\u1ec7t " + MARK


def xmp(pdf: Pdf) -> None:
    packet = f"<x:xmpmeta><dc:creator>{MARK}</dc:creator></x:xmpmeta>".encode()
    pdf.Root.Metadata = pdf.make_stream(packet, Type=Name.Metadata, Subtype=Name.XML)
    pdf.pages[0].obj.Metadata = pdf.make_stream(packet, Type=Name.Metadata, Subtype=Name.XML)


def private_data(pdf: Pdf) -> None:
    pdf.pages[0].obj.PieceInfo = Dictionary(App=Dictionary(Private=MARK))
    pdf.pages[0].obj.Thumb = pdf.make_stream(MARK.encode(), Width=1, Height=1)
    pdf.Root[Name("/VendorKey")] = MARK
    pdf.Root.SpiderInfo = Dictionary(V=1.0, C=Array([MARK]))


def page_template(pdf: Pdf) -> None:
    hidden = Dictionary(Type=Name.Template, Contents=pdf.make_stream(MARK.encode()))
    pdf.Root.Names = Dictionary(Templates=Dictionary(Names=Array(["t", pdf.make_indirect(hidden)])))


def hidden_annotation(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Text, Contents=MARK, F=2)


def signature(pdf: Pdf) -> None:
    annotate(pdf, Subtype=Name.Widget, FT=Name.Sig, T="Signature1",
             V=Dictionary(Type=Name.Sig, Name=MARK, Contents=b"\x30\x82"))  # fmt: skip
    pdf.Root.AcroForm = Dictionary(Fields=Array([pdf.pages[0].obj.Annots[0]]), SigFlags=3)


def external_stream(pdf: Pdf) -> None:
    form = pdf.make_stream(b"", Type=Name.XObject, Subtype=Name.Form, BBox=[0, 0, 1, 1])
    form[Name.F] = f"{MARK}.bin"
    form[Name("/Ref")] = Dictionary(F=f"{MARK}.pdf", Page=0)
    pdf.pages[0].obj.Resources.XObject = Dictionary(X=form)


CASES: list[tuple[Callable[[Pdf], None], str]] = [
    (named_javascript, "javascript"),
    (open_action, "javascript"),
    (additional_actions, "javascript"),
    (annotation_javascript, "javascript"),
    (chained_action, "javascript"),
    (outline_action, "javascript"),
    (field_action, "javascript"),
    (launch_action, "actions"),
    (submit_action, "actions"),
    (remote_goto, "actions"),
    (script_uri, "actions"),
    (unc_uri, "actions"),
    (embedded_files, "embeddedFiles"),
    (associated_files, "embeddedFiles"),
    (file_annotation, "embeddedFiles"),
    (portfolio, "embeddedFiles"),
    (rich_media, "multimedia"),
    (three_d, "multimedia"),
    (xfa, "xfa"),
    (document_info, "metadata"),
    (xmp, "metadata"),
    (private_data, "privateData"),
    (page_template, "privateData"),
    (hidden_annotation, "hiddenAnnotations"),
    (signature, "signatures"),
    (external_stream, "externalReferences"),
]


@pytest.mark.parametrize(("plant", "category"), CASES, ids=lambda x: getattr(x, "__name__", ""))
def test_removes(plant: Callable[[Pdf], None], category: str) -> None:
    pdf = new_pdf(2)
    plant(pdf)
    data = to_bytes(pdf)
    assert contains(data, MARK), "the marker must be findable before"
    report, output = succeed("sanitize", data)
    assert not contains(output, MARK)
    assert report["removed"][category] >= 1
    texts = page_texts(output)
    assert "Visible page 1" in texts[0]
    assert "Visible page 2" in texts[1]


def test_a_clean_file_reports_nothing_removed() -> None:
    report, _ = succeed("sanitize", make_pdf(1))
    assert set(report["removed"].values()) == {0}


def test_no_active_key_is_left_in_the_expanded_file() -> None:
    pdf = new_pdf(1)
    for plant, _ in CASES:
        plant(pdf)
    content = expanded(succeed("sanitize", to_bytes(pdf))[1])
    for key in (b"/JavaScript", b"/JS", b"/AA", b"/OpenAction", b"/Launch", b"/EmbeddedFile",
                b"/Filespec", b"/XFA", b"/Metadata", b"/PieceInfo", b"/Author"):  # fmt: skip
        assert key not in content, key


def test_removes_earlier_revisions() -> None:
    """A deleted secret in the history of incremental updates."""
    pdf = new_pdf(1)
    pdf.pages[0].obj.Contents = pdf.make_stream(f"BT ({MARK}) Tj ET".encode())
    original = to_bytes(pdf)
    with pikepdf.open(io.BytesIO(original)) as opened:
        number = opened.pages[0].obj.Contents.objgen[0]
        size = int(opened.trailer.Size)
    body = page_text(1)
    offset = len(original)
    update = b"%d 0 obj\n<< /Length %d >>\nstream\n%sendstream\nendobj\n" % (
        number,
        len(body),
        body,
    )
    start = original.rindex(b"startxref\n") + 10
    previous = int(original[start:].split()[0])
    root = original[original.rindex(b"/Root") :].split()[1]
    updated = (
        original + update
        + b"xref\n%d 1\n%010d 00000 n \n" % (number, offset)
        + b"trailer\n<< /Size %d /Root %s 0 R /Prev %d >>\n" % (size, root, previous)
        + b"startxref\n%d\n%%%%EOF\n" % (offset + len(update))
    )  # fmt: skip
    assert "Visible page 1" in page_texts(updated)[0]
    assert contains(updated, MARK)
    _, output = succeed("sanitize", updated)
    assert not contains(output, MARK)
    assert output.count(b"%%EOF") == 1
    assert "Visible page 1" in page_texts(output)[0]


def test_removes_data_after_the_end_and_unreferenced_objects() -> None:
    data = make_pdf(1) + MARK.encode()
    data = data.replace(b"\nxref\n", b"\n99 0 obj\n(" + MARK.encode() + b")\nendobj\nxref\n")
    _, output = succeed("sanitize", data)
    assert not contains(output, MARK)


# Links


def link_uri(output: bytes) -> list[str]:
    with pikepdf.open(io.BytesIO(output)) as pdf:
        annotations = pdf.pages[0].obj.get(Name.Annots)
        if annotations is None:
            return []
        return [str(item.A.URI) for item in annotations if Name.A in item]


def test_ordinary_links_are_kept_unless_asked() -> None:
    pdf = new_pdf(1)
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.URI, URI="https://example.org/a"))
    data = to_bytes(pdf)
    assert link_uri(succeed("sanitize", data)[1]) == ["https://example.org/a"]
    report, output = succeed("sanitize", data, {"removeLinks": True})
    assert link_uri(output) == []
    assert not contains(output, "example.org")
    assert report["removed"]["links"] == 1


def test_internal_navigation_is_kept() -> None:
    pdf = new_pdf(2)
    target = Array([pdf.pages[1].obj, Name.Fit])
    annotate(pdf, Subtype=Name.Link, A=Dictionary(S=Name.GoTo, D=target))
    pdf.Root.Dests = Dictionary(chapter=target)
    with pikepdf.open(io.BytesIO(succeed("sanitize", to_bytes(pdf))[1])) as result:
        assert result.pages[0].obj.Annots[0].A.S == Name.GoTo
        assert Name("/chapter") in result.Root.Dests


def test_form_fields_and_comments_are_kept() -> None:
    pdf = new_pdf(1)
    field_action(pdf)
    pdf.pages[0].obj.Annots[0].V = "typed value"
    note = Dictionary(Type=Name.Annot, Subtype=Name.Text, Rect=[0, 0, 9, 9], Contents="A comment")
    pdf.pages[0].obj.Annots.append(pdf.make_indirect(note))
    _, output = succeed("sanitize", to_bytes(pdf))
    assert contains(output, "typed value")
    assert contains(output, "A comment")


# Layers


def layers(pdf: Pdf, **config: Any) -> tuple[Dictionary, Dictionary]:
    shown = pdf.make_indirect(Dictionary(Type=Name.OCG, Name="Shown layer"))
    hidden = pdf.make_indirect(Dictionary(Type=Name.OCG, Name=f"{MARK} layer"))
    settings = config or {"OFF": Array([hidden])}
    pdf.Root.OCProperties = Dictionary(OCGs=Array([shown, hidden]), D=Dictionary(**settings))
    return shown, hidden


def layered_page(pdf: Pdf, content: bytes, **properties: Any) -> None:
    pdf.pages[0].obj.Resources.Properties = Dictionary(**properties)
    pdf.pages[0].obj.Contents = pdf.make_stream(content)


def test_removes_text_in_a_hidden_layer_and_keeps_the_visible_one() -> None:
    pdf = new_pdf(1)
    shown, hidden = layers(pdf)
    layered_page(
        pdf,
        b"/OC /S BDC BT /F1 12 Tf 50 700 Td (Shown text) Tj ET EMC\n"
        b"/OC /H BDC BT /F1 12 Tf 50 600 Td (" + MARK.encode() + b") Tj ET EMC\n"
        b"BT /F1 12 Tf 50 500 Td (Plain text) Tj ET\n",
        S=shown,
        H=hidden,
    )
    data = to_bytes(pdf)
    assert contains(data, MARK)
    report, output = succeed("sanitize", data)
    assert not contains(output, MARK)
    assert report["removed"]["hiddenLayers"] == 1
    text = page_texts(output)[0]
    assert "Shown text" in text
    assert "Plain text" in text
    assert b"/OCProperties" not in expanded(output)


def test_removes_images_and_forms_that_only_a_hidden_layer_uses() -> None:
    pdf = new_pdf(1)
    shown, hidden = layers(pdf)

    def form(text: str, **extra: Any) -> Stream:
        return pdf.make_stream(
            f"BT /F1 9 Tf 5 5 Td ({text}) Tj ET".encode(),
            Type=Name.XObject, Subtype=Name.Form, BBox=[0, 0, 99, 99], **extra,
        )  # fmt: skip

    pdf.pages[0].obj.Resources.XObject = Dictionary(
        InHidden=form(MARK), Tagged=form(MARK, OC=hidden), Good=form("Good form", OC=shown)
    )
    layered_page(pdf, b"/OC /H BDC /InHidden Do EMC /Tagged Do /Good Do\n", H=hidden)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert contains(output, "Good form")


def test_removes_hidden_content_nested_in_a_visible_form() -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    form = pdf.make_stream(
        b"/OC /H BDC (" + MARK.encode() + b") Tj EMC BT /F1 9 Tf (Form text) Tj ET",
        Type=Name.XObject, Subtype=Name.Form, BBox=[0, 0, 99, 99],
        Resources=Dictionary(Properties=Dictionary(H=hidden)),
    )  # fmt: skip
    pdf.pages[0].obj.Resources.XObject = Dictionary(F=form)
    pdf.pages[0].obj.Contents = pdf.make_stream(b"/F Do")
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert contains(output, "Form text")


def test_removes_annotations_on_a_hidden_layer() -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    annotate(pdf, Subtype=Name.Text, Contents=MARK, OC=hidden)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)


@pytest.mark.parametrize(
    ("policy", "removed"),
    [("AnyOn", False), ("AllOn", True), ("AnyOff", False), ("AllOff", True)],
)
def test_membership_policies(policy: str, removed: bool) -> None:
    pdf = new_pdf(1)
    shown, hidden = layers(pdf)
    group = Dictionary(Type=Name.OCMD, OCGs=Array([shown, hidden]), P=Name("/" + policy))
    layered_page(pdf, b"/OC /M BDC BT /F1 9 Tf (Policy text) Tj ET EMC", M=group)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert contains(output, "Policy text") is not removed


def test_base_state_off_hides_every_layer_that_is_not_on() -> None:
    pdf = new_pdf(1)
    shown, hidden = layers(pdf)
    pdf.Root.OCProperties.D = Dictionary(BaseState=Name.OFF, ON=Array([shown]))
    layered_page(pdf, b"/OC /S BDC (Kept) Tj EMC /OC /H BDC (Dropped) Tj EMC", S=shown, H=hidden)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert contains(output, "Kept")
    assert not contains(output, "Dropped")


def test_state_changes_inside_a_hidden_layer_still_apply() -> None:
    """Only painting is skipped, so later content keeps its place and font."""
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    layered_page(
        pdf,
        b"BT /OC /H BDC /F1 20 Tf 30 400 Td (x) Tj EMC (After) Tj ET\n"
        b"/OC /H BDC 1 0 0 rg 7 7 77 77 re f 0 0 100 100 re W n EMC 5 5 6 6 re f\n",
        H=hidden,
    )
    _, output = succeed("sanitize", to_bytes(pdf))
    with pikepdf.open(io.BytesIO(output)) as result:
        content = result.pages[0].Contents.read_bytes().split()
    text = b" ".join(content)
    assert b"/F1 20 Tf 30 400 Td (After) Tj" in text
    assert b"77" not in content
    assert b"0 0 100 100 re W n" in text
    assert b"5 5 6 6 re f" in text


def test_structure_text_of_removed_layers_is_removed() -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    layered_page(pdf, b"/OC /H BDC /P << /MCID 0 >> BDC (x) Tj EMC EMC", H=hidden)
    element = pdf.make_indirect(Dictionary(S=Name.P, ActualText=MARK, K=0, Pg=pdf.pages[0].obj))
    pdf.Root.StructTreeRoot = pdf.make_indirect(
        Dictionary(Type=Name.StructTreeRoot, K=Array([element]))
    )
    report, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert report["structureRemoved"] is True


def test_page_content_is_untouched_when_there_are_no_layers() -> None:
    data = make_pdf(1)
    _, output = succeed("sanitize", data)
    with pikepdf.open(io.BytesIO(output)) as result:
        assert result.pages[0].Contents.read_bytes() == page_text(1)


def test_malformed_values_do_not_stop_the_removal() -> None:
    pdf = new_pdf(1)
    pdf.Root.Names = Array([1, 2])
    pdf.Root.AcroForm = 7
    pdf.Root.OCProperties = Name.Broken
    pdf.Root.OpenAction = Array([javascript()])
    pdf.pages[0].obj.Annots = Array([1, Array([javascript()]), javascript()])
    outcome, output = run_tool("sanitize", to_bytes(pdf))
    assert outcome.error is None
    assert not contains(output, MARK)


def test_deeply_nested_direct_objects() -> None:
    pdf = new_pdf(1)
    node = Dictionary(JS=MARK)
    for _ in range(80):
        node = Dictionary(Child=node)
    pdf.pages[0].obj[Name("/Odd")] = node
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
