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


ACTIONS: dict[str, Callable[[], Any]] = {
    "script as tag": lambda: Dictionary(Type=Name.StructElem, S=Name.JavaScript, JS=MARK),
    "launch as tag": lambda: Dictionary(Type=Name.StructElem, S=Name.Launch, F=MARK),
    "unknown": lambda: Dictionary(S=Name.Unknown, Data=MARK),
    "as attribute": lambda: Dictionary(S=Name.GoToR, O=Name.Layout, F=MARK),
    "no type": lambda: Dictionary(Data=MARK),
    "list": lambda: Array([Dictionary(S=Name.Launch, F=MARK)]),
    "named": lambda: Dictionary(S=Name.Named, N=Name.Print, Data=MARK),
    "place of no kind": lambda: Dictionary(S=Name.GoTo, D=Dictionary(Data=MARK)),
}


@pytest.mark.parametrize("kind", ACTIONS)
@pytest.mark.parametrize("place", ["link", "bookmark", "tagged link"])
def test_an_action_is_judged_by_where_it_is_used(kind: str, place: str) -> None:
    pdf = new_pdf(1)
    shared = pdf.make_indirect(ACTIONS[kind]())
    if place == "bookmark":
        item = pdf.make_indirect(Dictionary(Title="Chapter", A=shared))
        pdf.Root.Outlines = pdf.make_indirect(Dictionary(First=item, Last=item, Count=1))
        item.Parent = pdf.Root.Outlines
    else:
        annotate(pdf, Subtype=Name.Link, A=shared)
    if place == "tagged link":
        # The tree of tags names the link and its action as if they were tags.
        items = Array([shared, pdf.pages[0].obj.Annots[0]])
        root = Dictionary(Type=Name.StructTreeRoot, K=items)
        pdf.Root.StructTreeRoot = pdf.make_indirect(root)
    report, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert report["removed"]["actions"] + report["removed"]["javascript"] >= 1


def test_an_allowed_action_loses_everything_else() -> None:
    pdf = new_pdf(1)
    link = Dictionary(S=Name.URI, URI="https://example.org/a", Data=MARK, Next=javascript())
    annotate(pdf, Subtype=Name.Link, A=link)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert link_uri(output) == ["https://example.org/a"]


def test_tags_with_the_names_of_actions_and_resources_called_a_are_kept() -> None:
    pdf = new_pdf(1)
    attributes = Dictionary(O=Name.Layout, Placement=Name.Block)
    element = pdf.make_indirect(Dictionary(S=Name.Sound, K=0, A=attributes, Alt="Description"))
    pdf.Root.StructTreeRoot = pdf.make_indirect(Dictionary(K=Array([element])))
    page = pdf.pages[0].obj
    page.Resources.Font.A = page.Resources.Font.F1
    page.Contents = pdf.make_stream(b"BT /A 12 Tf 50 700 Td (Text in A) Tj ET")
    _, output = succeed("sanitize", to_bytes(pdf))
    with pikepdf.open(io.BytesIO(output)) as result:
        kept = result.Root.StructTreeRoot.K[0]
        assert (str(kept.Alt), kept.A.O) == ("Description", Name.Layout)
        assert Name.A in result.pages[0].obj.Resources.Font


@pytest.mark.parametrize("flags", [2, 32, 34, 36])
def test_removes_annotations_that_are_not_shown(flags: int) -> None:
    pdf = new_pdf(1)
    drawing = text_form(pdf, b"BT /F1 9 Tf (" + MARK.encode() + b") Tj ET")
    annotate(pdf, Subtype=Name.Stamp, Contents=MARK, F=flags, AP=Dictionary(N=drawing))
    report, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert report["removed"]["hiddenAnnotations"] == 1


def test_removes_hidden_fields_with_their_values() -> None:
    pdf = new_pdf(1)

    def widget(**entries: Any) -> Any:
        rect = [10, 10, 50, 50]
        return pdf.make_indirect(
            Dictionary(Type=Name.Annot, Subtype=Name.Widget, Rect=rect, **entries)
        )

    shown = widget(FT=Name.Tx, T="shown", V="typed value")
    hidden = widget(FT=Name.Tx, T="hidden", V=MARK, F=2)
    kid = widget(F=32)
    parent = pdf.make_indirect(Dictionary(FT=Name.Tx, T="parent", V=MARK, Kids=Array([kid])))
    kid.Parent = parent
    pdf.pages[0].obj.Annots = Array([shown, hidden, kid])
    pdf.Root.AcroForm = Dictionary(Fields=Array([shown, hidden, parent]))
    report, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert contains(output, "typed value")
    assert report["removed"]["hiddenAnnotations"] == 2
    with pikepdf.open(io.BytesIO(output)) as result:
        assert len(result.Root.AcroForm.Fields) == 1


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


def text_form(pdf: Pdf, content: bytes, **entries: Any) -> Stream:
    return pdf.make_stream(
        content, Type=Name.XObject, Subtype=Name.Form, BBox=[0, 0, 600, 800], **entries
    )


HIDDEN = b"/OC /H BDC BT /F1 12 Tf 50 600 Td (" + MARK.encode() + b") Tj ET EMC\n"
VISIBLE = b"BT /F1 12 Tf 50 500 Td (Plain text) Tj ET\n"


def test_a_form_finds_layers_in_the_resources_around_it() -> None:
    """Its own resources exist, but do not list the layer."""
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    own = Dictionary(Font=pdf.pages[0].obj.Resources.Font)
    inner = text_form(pdf, HIDDEN + VISIBLE, Resources=own)
    outer = text_form(pdf, b"/In Do", Resources=Dictionary(XObject=Dictionary(In=inner)))
    pdf.pages[0].obj.Resources.XObject = Dictionary(Out=outer)
    layered_page(pdf, b"/Out Do", H=hidden)
    report, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert "Plain text" in page_texts(output)[0]
    assert report["removed"]["hiddenLayers"] == 1


@pytest.mark.parametrize("hidden_page", [0, 1])
def test_a_shared_form_follows_the_layers_of_each_page(hidden_page: int) -> None:
    pdf = new_pdf(2)
    shown, hidden = layers(pdf)
    inner = text_form(pdf, b"/OC /X BDC BT /F1 12 Tf 50 600 Td (Shared text) Tj ET EMC")
    outer = text_form(pdf, b"/In Do")
    for number, page in enumerate(pdf.pages):
        page.obj.Resources.XObject = Dictionary(Out=outer, In=inner)
        layer = hidden if number == hidden_page else shown
        page.obj.Resources.Properties = Dictionary(X=layer)
        page.obj.Contents = pdf.make_stream(b"/Out Do " + VISIBLE)
    _, output = succeed("sanitize", to_bytes(pdf))
    texts = page_texts(output)
    assert "Shared text" not in texts[hidden_page]
    assert "Shared text" in texts[1 - hidden_page]
    assert all("Plain text" in text for text in texts)


def memberships(pdf: Pdf, hidden: Any, shown: Any) -> dict[str, tuple[Any, bool]]:
    inner = pdf.make_indirect(Dictionary(Type=Name.OCMD, OCGs=hidden))
    opposite = Dictionary(Type=Name.OCMD, OCGs=hidden, P=Name.AllOff)
    loop = pdf.make_indirect(Dictionary(Type=Name.OCMD))
    loop.OCGs = Array([loop])
    return {
        "nested": (Dictionary(Type=Name.OCMD, OCGs=Array([inner])), True),
        "nested twice": (Dictionary(Type=Name.OCMD, OCGs=Dictionary(OCGs=inner)), True),
        "nested opposite": (Dictionary(Type=Name.OCMD, OCGs=Array([opposite])), False),
        "without type": (Dictionary(OCGs=Array([hidden])), True),
        "expression": (Dictionary(Type=Name.OCMD, VE=Array([Name.And, shown, inner])), True),
        "not": (Dictionary(Type=Name.OCMD, VE=Array([Name.Not, shown])), True),
        "loop": (loop, True),
        "empty": (Dictionary(Type=Name.OCMD, OCGs=Array([])), False),
    }


@pytest.mark.parametrize(
    "case",
    ["nested", "nested twice", "nested opposite", "without type", "expression", "not", "loop",
     "empty"],
)  # fmt: skip
def test_nested_memberships(case: str) -> None:
    pdf = new_pdf(1)
    shown, hidden = layers(pdf)
    group, removed = memberships(pdf, hidden, shown)[case]
    layered_page(pdf, HIDDEN + VISIBLE, H=group)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert contains(output, MARK) is not removed
    assert "Plain text" in page_texts(output)[0]


def usage(category: str, **entries: Any) -> Callable[[], Dictionary]:
    return lambda: Dictionary({f"/{category}": Dictionary(**entries)})


@pytest.mark.parametrize(
    ("settings", "event", "intent", "removed"),
    [
        (usage("View", ViewState=Name.OFF), Name.View, None, True),
        (usage("Print", PrintState=Name.OFF), Name.View, None, True),
        (usage("Zoom", min=4), Name.View, None, True),
        (usage("Zoom", max=4), Name.View, None, False),
        (usage("View", ViewState=Name.ON), Name.View, None, False),
        (usage("View", ViewState=Name.OFF), Name.Print, None, False),
        (usage("View", ViewState=Name.OFF), None, None, False),
        (usage("View", ViewState=Name.OFF), Name.View, Name.Design, False),
    ],
)
def test_usage_settings_for_viewing(
    settings: Callable[[], Dictionary], event: Any, intent: Any, removed: bool
) -> None:
    """They count only if the document applies them when it is viewed."""
    pdf = new_pdf(1)
    _, group = layers(pdf, BaseState=Name.ON)
    group.Usage = settings()
    if intent is not None:
        group.Intent = intent
    if event is not None:
        categories = Array([Name(key) for key in group.Usage.keys()])
        rule = Dictionary(Event=event, Category=categories, OCGs=Array([group]))
        pdf.Root.OCProperties.D.AS = Array([rule])
    layered_page(pdf, HIDDEN + VISIBLE, H=group)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert (MARK in page_texts(output)[0]) is not removed
    assert "Plain text" in page_texts(output)[0]


def test_a_design_layer_that_is_off_stays_visible() -> None:
    pdf = new_pdf(1)
    _, group = layers(pdf)
    group.Intent = Name.Design
    layered_page(pdf, HIDDEN, H=group)
    assert MARK in page_texts(succeed("sanitize", to_bytes(pdf))[1])[0]


def in_pattern(pdf: Pdf, layer: Any, content: bytes) -> bytes:
    pattern = pdf.make_stream(
        content, Type=Name.Pattern, PatternType=1, PaintType=1, TilingType=1,
        BBox=[0, 0, 600, 800], XStep=600, YStep=800,
        Resources=Dictionary(Font=pdf.pages[0].obj.Resources.Font),
    )  # fmt: skip
    pdf.pages[0].obj.Resources.Pattern = Dictionary(P1=pattern)
    return b"/Pattern cs /P1 scn 0 0 600 800 re f\n"


def in_mask(pdf: Pdf, layer: Any, content: bytes) -> bytes:
    group = Dictionary(S=Name.Transparency, CS=Name.DeviceGray)
    mask = Dictionary(S=Name.Luminosity, G=text_form(pdf, content, Group=group))
    pdf.pages[0].obj.Resources.ExtGState = Dictionary(G1=Dictionary(SMask=mask))
    return b"/G1 gs 0 0 600 800 re f\n"


def in_glyph(pdf: Pdf, layer: Any, content: bytes) -> bytes:
    glyph = pdf.make_stream(b"600 0 d0 " + content)
    pdf.pages[0].obj.Resources.Font.T3 = Dictionary(
        Type=Name.Font, Subtype=Name.Type3, FontBBox=[0, 0, 600, 800], FirstChar=65, LastChar=65,
        FontMatrix=[0.001, 0, 0, 0.001, 0, 0], Widths=[600], CharProcs=Dictionary(a=glyph),
        Encoding=Dictionary(Type=Name.Encoding, Differences=Array([65, Name.a])),
    )  # fmt: skip
    return b"BT /T3 12 Tf 50 400 Td (A) Tj ET\n"


def in_appearance(pdf: Pdf, layer: Any, content: bytes) -> bytes:
    annotate(pdf, Subtype=Name.Stamp, AP=Dictionary(N=text_form(pdf, content)))
    return b""


@pytest.mark.parametrize("place", [in_pattern, in_mask, in_glyph, in_appearance])
def test_removes_hidden_content_wherever_it_is_drawn(place: Callable[..., bytes]) -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    content = place(pdf, hidden, HIDDEN + VISIBLE)
    layered_page(pdf, content + b"BT /F1 12 Tf 50 300 Td (End) Tj ET", H=hidden)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert contains(output, "Plain text")
    assert "End" in page_texts(output)[0]


def test_drops_a_pattern_that_only_a_hidden_section_selects() -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    paint = in_pattern(pdf, hidden, b"BT /F1 9 Tf (" + MARK.encode() + b") Tj ET")
    layered_page(pdf, b"q /OC /H BDC " + paint + b"EMC Q " + VISIBLE, H=hidden)
    _, output = succeed("sanitize", to_bytes(pdf))
    assert not contains(output, MARK)
    assert "Plain text" in page_texts(output)[0]


def test_keeps_color_spaces_that_content_does_not_name() -> None:
    pdf = new_pdf(1)
    _, hidden = layers(pdf)
    space = Array([Name.CalRGB, Dictionary(WhitePoint=[0.95, 1, 1.09])])
    pdf.pages[0].obj.Resources.ColorSpace = Dictionary(DefaultRGB=space, CS1=space, CS2=space)
    image = b"BI /W 1 /H 1 /BPC 8 /CS /CS1 ID abc\nEI\n"
    layered_page(pdf, HIDDEN + image + VISIBLE, H=hidden)
    with pikepdf.open(io.BytesIO(succeed("sanitize", to_bytes(pdf))[1])) as result:
        spaces = result.pages[0].obj.Resources.ColorSpace
        assert set(spaces.keys()) == {"/DefaultRGB", "/CS1"}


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
