"""Cleaning of Office files before LibreOffice sees them."""

import io
import re
import zipfile
from pathlib import Path

import openpyxl
import pytest

from app.errors import ToolError
from app.filetypes import DOCX, PPTX, XLSX, FileType
from app.ooxml import Prepared, prepare
from tests import office_graphics as graphics
from tests import office_samples as samples
from tests.office_samples import add_relationship, edit

DOC_RELS = "word/_rels/document.xml.rels"


def clean(
    tmp_path: Path, data: bytes, kind: FileType = DOCX, **options: bool
) -> tuple[Prepared, dict[str, bytes]]:
    source, target = tmp_path / "in", tmp_path / "out"
    source.write_bytes(data)
    prepared = prepare(source, target, kind, **options)
    with zipfile.ZipFile(io.BytesIO(target.read_bytes())) as archive:
        return prepared, {name: archive.read(name) for name in archive.namelist()}


def refused(tmp_path: Path, data: bytes, kind: FileType = DOCX) -> tuple[str, object]:
    with pytest.raises(ToolError) as caught:
        clean(tmp_path, data, kind)
    return caught.value.code, caught.value.details


def with_link(kind: str, target: str, mode: str = 'TargetMode="External"') -> bytes:
    return edit(samples.word(), lambda parts: add_relationship(parts, DOC_RELS, kind, target, mode))


def test_an_ordinary_document_keeps_every_part(tmp_path: Path) -> None:
    data = samples.word(samples.VIETNAMESE, picture=samples.png())
    prepared, parts = clean(tmp_path, data)
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert set(parts) == set(archive.namelist())
    assert samples.VIETNAMESE in parts["word/document.xml"].decode()
    assert prepared.removed == {}


@pytest.mark.parametrize(
    ("kind", "target"),
    [
        ("image", "http://127.0.0.1/a.png"),
        ("image", "file:///etc/hostname"),
        ("image", "\\\\server\\share\\a.png"),
        ("attachedTemplate", "https://a.example/t.dotm"),
        ("oleObject", "file:///C:/book.xlsx"),
        ("frame", "http://a.example/"),
        ("hyperlink", "file:///etc/passwd"),
        ("hyperlink", "javascript:alert(1)"),
        ("hyperlink", "vnd.sun.star.script:x"),
    ],
)
def test_references_to_other_places_are_removed(tmp_path: Path, kind: str, target: str) -> None:
    prepared, parts = clean(tmp_path, with_link(kind, target))
    assert target.encode() not in parts[DOC_RELS]
    assert prepared.removed == {"externalReferences": 1}


def test_an_address_that_is_not_marked_as_external_is_removed_too(tmp_path: Path) -> None:
    _, parts = clean(tmp_path, with_link("image", "file:///etc/hostname", ""))
    assert b"hostname" not in parts[DOC_RELS]


@pytest.mark.parametrize(
    "target", ["https://a.example/x", "http://a.example", "mailto:a@b.example"]
)
def test_ordinary_links_stay(tmp_path: Path, target: str) -> None:
    prepared, parts = clean(tmp_path, with_link("hyperlink", target))
    assert target.encode() in parts[DOC_RELS]
    assert prepared.removed == {}


def test_imported_chunks_are_removed(tmp_path: Path) -> None:
    """They can hold HTML, which would load its pictures."""
    _, parts = clean(tmp_path, with_link("aFChunk", "chunk.html", ""))
    assert b"chunk.html" not in parts[DOC_RELS]


def test_links_inside_embedded_documents_are_removed(tmp_path: Path) -> None:
    inner = with_link("image", "file:///etc/hostname")
    data = edit(samples.word(), lambda parts: parts.update({"word/embeddings/a.docx": inner}))
    _, parts = clean(tmp_path, data)
    with zipfile.ZipFile(io.BytesIO(parts["word/embeddings/a.docx"])) as archive:
        assert b"hostname" not in archive.read(DOC_RELS)


@pytest.mark.parametrize(
    ("data", "kind"),
    [
        (samples.with_macros(samples.word()), "macros"),
        (with_link("control", "activeX/activeX1.xml", ""), "activex"),
        (with_link("oleObject", "embeddings/oleObject1.bin", ""), "embedded-object"),
    ],
)
def test_active_content_is_refused(tmp_path: Path, data: bytes, kind: str) -> None:
    assert refused(tmp_path, data) == ("active-content-blocked", {"kind": kind})


def test_macros_are_found_by_content_type(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        parts["[Content_Types].xml"] = parts["[Content_Types].xml"].replace(
            b"wordprocessingml.document.main+xml", b"macroEnabled.main+xml"
        )

    data = edit(samples.word(), change)
    assert refused(tmp_path, data) == ("active-content-blocked", {"kind": "macros"})


@pytest.mark.parametrize("encoding", ["utf-8", "utf-16", "utf-32", "utf-32-be"])
def test_document_type_declarations_are_refused(tmp_path: Path, encoding: str) -> None:
    text = f'<?xml version="1.0" encoding="{encoding}"?><!DOCTYPE a [<!ENTITY b "c">]><a>&b;</a>'
    data = edit(samples.word(), lambda parts: parts.update({"word/x.xml": text.encode(encoding)}))
    assert refused(tmp_path, data)[0] == "corrupt-file"


@pytest.mark.parametrize(
    ("codec", "name"),
    [
        ("utf-16-le", "UTF-16"),
        ("utf-16-le", None),
        ("utf-16-be", "UTF-16"),
        ("utf-16-be", None),
        ("utf-32-le", "UTF-32LE"),
        ("utf-32-be", "UTF-32BE"),
        ("utf-32-be", "ISO-10646-UCS-4"),
        ("utf-32-be", None),
    ],
)
@pytest.mark.parametrize("mark", ["", "\ufeff"])
def test_no_encoding_hides_a_reference(
    tmp_path: Path, codec: str, name: str | None, mark: str
) -> None:
    """Such a part is either cleaned like any other or refused."""

    def change(parts: dict[str, bytes]) -> None:
        text = re.sub(r"<\?xml.*?\?>\s*", "", parts[DOC_RELS].decode())
        declaration = f'<?xml version="1.0" encoding="{name}"?>' if name else ""
        parts[DOC_RELS] = (mark + declaration + text).encode(codec)

    data = edit(with_link("image", "file:///etc/hostname"), change)
    try:
        _, parts = clean(tmp_path, data)
    except ToolError:
        assert refused(tmp_path, data)[0] == "corrupt-file"
    else:
        assert b"hostname" not in parts[DOC_RELS].replace(b"\0", b"")


def test_broken_xml_is_refused(tmp_path: Path) -> None:
    data = edit(samples.word(), lambda parts: parts.update({DOC_RELS: b"<Relationships"}))
    assert refused(tmp_path, data)[0] == "corrupt-file"


@pytest.mark.parametrize(
    "instruction",
    [
        (' INCLUDEPICTURE "file:///etc/hostname" \\d ',),
        (' INCLUDETEXT "/etc/passwd" ',),
        ("DDE", "AUTO excel ", '"x.xlsx" "A1"'),
        (' dde cmd "/c calc" ',),
        (" LINK Excel.Sheet.12 ",),
        (' HYPERLINK "file:///etc/passwd" ',),
        (" SOMETHINGNEW ",),
    ],
)
def test_fields_that_reach_outside_lose_their_instruction(
    tmp_path: Path, instruction: tuple[str, ...]
) -> None:
    prepared, parts = clean(tmp_path, samples.word_with_field(*instruction))
    body = parts["word/document.xml"]
    for text in instruction:
        assert text.strip(' "').encode() not in body
    assert b"cached result" in body
    assert prepared.removed == {"fields": 1}


@pytest.mark.parametrize(
    "instruction", [" PAGE ", " TOC \\o ", ' HYPERLINK "https://a.example" ', ' HYPERLINK \\l "a" ']
)
def test_ordinary_fields_stay(tmp_path: Path, instruction: str) -> None:
    prepared, parts = clean(tmp_path, samples.word_with_field(instruction))
    assert instruction.replace('"', "&quot;").encode() in parts["word/document.xml"].replace(
        b'"', b"&quot;"
    )
    assert prepared.removed == {}


def test_simple_fields_are_checked_too(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        parts["word/document.xml"] = parts["word/document.xml"].replace(
            b"<w:sectPr",
            b'<w:p><w:fldSimple w:instr=" INCLUDETEXT /etc/passwd "><w:r><w:t>old</w:t></w:r>'
            b"</w:fldSimple></w:p><w:sectPr",
            1,
        )

    _, parts = clean(tmp_path, edit(samples.word(), change))
    assert b"passwd" not in parts["word/document.xml"]
    assert b"old" in parts["word/document.xml"]


SHEET = "xl/worksheets/sheet1.xml"


@pytest.mark.parametrize(
    "formula",
    [
        '=DDE("soffice","file:///x.xlsx","A1")',
        "=cmd|'/c calc'!A0",
        '=WEBSERVICE("http://a.example")',
        '=_xlfn.WEBSERVICE("http://a.example")',
        "='[1]Sheet1'!A1",
        '=CELL("filename")',
        '=HYPERLINK("file:///etc/passwd","x")',
    ],
)
def test_formulas_that_reach_outside_are_removed(tmp_path: Path, formula: str) -> None:
    prepared, parts = clean(tmp_path, samples.excel([["a", formula, "=1+2"]]), XLSX)
    assert parts[SHEET].count(b"<f>") == 1
    assert b"<f>1+2</f>" in parts[SHEET]
    assert prepared.removed == {"formulas": 1}


def test_a_formula_keeps_its_last_value(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        parts[SHEET] = parts[SHEET].replace(b"<v></v>", b"<v>42</v>").replace(b"<v/>", b"<v>42</v>")

    data = edit(samples.excel([["=WEBSERVICE(A2)"]]), change)
    _, parts = clean(tmp_path, data, XLSX)
    assert b"<v>42</v>" in parts[SHEET]


def test_dangerous_names_and_dde_links_are_removed(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        name = b"<definedName name=\"x\">cmd|'/c calc'!A0</definedName>"
        parts["xl/workbook.xml"] = parts["xl/workbook.xml"].replace(
            b"<definedNames/>", b"<definedNames>" + name + b"</definedNames>"
        )
        assert name in parts["xl/workbook.xml"]
        parts["xl/externalLinks/externalLink1.xml"] = (
            b'<externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            b'<ddeLink ddeService="cmd" ddeTopic="/c calc"/></externalLink>'
        )

    _, parts = clean(tmp_path, edit(samples.excel([[1]]), change), XLSX)
    assert b"/c calc" not in b"".join(parts.values())


def test_cells_are_limited(tmp_path: Path) -> None:
    code, details = refused(tmp_path, samples.excel([[1] * 100] * 501), XLSX)
    assert (code, details) == ("archive-too-large", {"cells": 50100, "maxCells": 50000})


def test_fit_to_width(tmp_path: Path) -> None:
    _, parts = clean(tmp_path, samples.excel([["a"] * 40]), XLSX, fit_to_width=True)
    assert parts
    sheet = openpyxl.load_workbook(io.BytesIO((tmp_path / "out").read_bytes())).active
    assert sheet is not None
    assert sheet.sheet_properties.pageSetUpPr.fitToPage
    assert (sheet.page_setup.fitToWidth, sheet.page_setup.fitToHeight) == (1, 0)


def test_slides_are_counted(tmp_path: Path) -> None:
    prepared, _ = clean(tmp_path, samples.powerpoint("a", "b", "c"), PPTX)
    assert prepared.slides == 3


def test_vietnamese_is_recognised(tmp_path: Path) -> None:
    assert clean(tmp_path, samples.word("Đường phố"))[0].vietnamese
    assert not clean(tmp_path, samples.word("Straße, déjà vu"))[0].vietnamese


def moved(old: str, new: str, encoding: str = "") -> bytes:
    """The same document with one part under another name or in another encoding."""

    def change(parts: dict[str, bytes]) -> None:
        body = parts.pop(old)
        if encoding:
            text = re.sub(r"^<\?xml[^>]*\?>", "", body.decode())
            body = f'<?xml version="1.0" encoding="{encoding}"?>{text}'.encode(encoding)
        parts[new] = body

    data = (
        samples.word_with_field(" INCLUDETEXT /etc/passwd ")
        if old.startswith("word/")
        else samples.excel([["=WEBSERVICE(A2)"]])
    )
    return edit(data, change)


@pytest.mark.parametrize("name", ["word/other.dat", "elsewhere/a.xml", "word/DOCUMENT.XML"])
def test_the_name_of_a_part_does_not_matter(tmp_path: Path, name: str) -> None:
    _, parts = clean(tmp_path, moved("word/document.xml", name))
    assert b"passwd" not in parts[name]


def test_the_place_of_a_worksheet_does_not_matter(tmp_path: Path) -> None:
    _, parts = clean(tmp_path, moved(SHEET, "xl/a.dat"), XLSX)
    assert b"WEBSERVICE" not in parts["xl/a.dat"]


def test_unknown_encodings_are_refused(tmp_path: Path) -> None:
    name = "word/document.xml"
    assert refused(tmp_path, moved(name, name, "cp037"))[0] == "corrupt-file"


def test_other_encodings_do_not_hide_anything(tmp_path: Path) -> None:
    name = "word/document.xml"
    _, parts = clean(tmp_path, moved(name, name, "utf-16"))
    assert parts[name].startswith(b"<?xml version='1.0' encoding='UTF-8'")
    assert b"passwd" not in parts[name]


def test_relationships_in_capital_letters_are_cleaned(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        parts["word/_rels/document.xml.RELS"] = parts.pop(DOC_RELS)

    _, parts = clean(tmp_path, edit(with_link("image", "file:///etc/hostname"), change))
    assert b"hostname" not in parts["word/_rels/document.xml.RELS"]


def test_svg_pictures_lose_references(tmp_path: Path) -> None:
    svg = (
        b'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">'
        b'<image xlink:href="file:///etc/hostname"/><use href="#a"/><a href="data:image/png,x"/>'
        b'<style>@import "http://a.example/x.css";</style><rect fill="url(#b)"/>'
        b'<rect style="fill:url(http://a.example/)"/></svg>'
    )
    data = edit(samples.word(), lambda parts: parts.update({"word/media/a.svg": svg}))
    prepared, parts = clean(tmp_path, data)
    result = parts["word/media/a.svg"]
    assert b"hostname" not in result
    assert b"a.example" not in result
    assert result.count(b"href=") == 2
    assert b"url(#b)" in result
    assert prepared.removed == {"externalReferences": 3}


# LibreOffice finds embedded objects by the element that refers to them. It does
# not look at the type of the relationship, the content type or the name.

KINDS = {"docx": DOCX, "pptx": PPTX, "xlsx": XLSX}
OBJECT = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\0" * 100
BLOCKED = ("active-content-blocked", {"kind": "embedded-object"})


@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize(
    "relationship",
    ["oleObject", "OLEOBJECT", "package", "image", "http://a.example/invented",
     "http://purl.oclc.org/ooxml/officeDocument/relationships/oleObject"],
)  # fmt: skip
def test_objects_are_refused_under_every_relationship(
    tmp_path: Path, kind: str, relationship: str
) -> None:
    data = graphics.sample(
        kind,
        lambda parts: graphics.add_object(
            parts, kind, OBJECT, relationship=relationship, name="picture.png"
        ),
    )
    assert refused(tmp_path, data, KINDS[kind]) == BLOCKED


@pytest.mark.parametrize(
    ("kind", "host"),
    [
        ("docx", "word/header1.xml"),
        ("docx", "word/footer1.xml"),
        ("pptx", "ppt/slideMasters/slideMaster1.xml"),
        ("pptx", "ppt/slideLayouts/slideLayout7.xml"),
        ("xlsx", "xl/drawings/d.xml"),
    ],
)
def test_objects_are_refused_in_every_part(tmp_path: Path, kind: str, host: str) -> None:
    def change(parts: dict[str, bytes]) -> None:
        if kind == "xlsx":
            graphics.insert(parts, host, "")
        graphics.add_object(parts, kind, OBJECT, host=host, relationship="image")

    assert refused(tmp_path, graphics.sample(kind, change), KINDS[kind]) == BLOCKED


def test_objects_are_refused_in_the_drawing_of_a_chart(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        chart = graphics.add_chart(parts, "pptx")
        host = "ppt/drawings/drawing1.xml"
        parts[host] = f"<c:userShapes {graphics.NAMES}></c:userShapes>".encode()
        graphics.relate(parts, chart, "chartUserShapes", f"/{host}")
        graphics.add_object(parts, "pptx", OBJECT, host=host, relationship="image")

    assert refused(tmp_path, graphics.sample("pptx", change), PPTX) == BLOCKED


def test_objects_are_refused_in_embedded_documents(tmp_path: Path) -> None:
    inner = graphics.sample(
        "xlsx", lambda p: graphics.add_object(p, "xlsx", OBJECT, relationship="image")
    )
    data = edit(samples.word(), lambda parts: parts.update({"word/embeddings/a.xlsx": inner}))
    assert refused(tmp_path, data) == BLOCKED


def test_a_linked_object_loses_its_target_even_when_it_is_inside(tmp_path: Path) -> None:
    def change(parts: dict[str, bytes]) -> None:
        graphics.add_object(parts, "docx", OBJECT, relationship="image")
        parts["word/document.xml"] = parts["word/document.xml"].replace(
            b'Type="Embed"', b'Type="Link"'
        )

    _, parts = clean(tmp_path, graphics.sample("docx", change))
    element = re.search(rb"<o:OLEObject[^>]*>", parts["word/document.xml"])
    assert element is not None
    assert b"r:id" not in element[0]


def test_activex_is_found_by_its_content(tmp_path: Path) -> None:
    ocx = b'<ax:ocx xmlns:ax="http://schemas.microsoft.com/office/2006/activeX"/>'
    data = edit(samples.word(), lambda parts: parts.update({"word/a.dat": ocx}))
    assert refused(tmp_path, data) == ("active-content-blocked", {"kind": "activex"})


@pytest.mark.parametrize("name", ["altChunk", "subDoc"])
def test_imported_parts_are_removed_under_every_relationship(tmp_path: Path, name: str) -> None:
    def change(parts: dict[str, bytes]) -> None:
        graphics.insert(parts, "word/document.xml", f'<w:{name} {graphics.NAMES} r:id="rId1"/>')

    prepared, parts = clean(tmp_path, graphics.sample("docx", change))
    assert name.encode() not in parts["word/document.xml"]
    assert prepared.removed == {"externalReferences": 1}


def test_binary_parts_of_a_workbook_are_emptied(tmp_path: Path) -> None:
    """LibreOffice reads any part with this ending as a binary sheet."""
    data = edit(samples.excel([[1]]), lambda parts: parts.update({"xl/s.bin": b"\x81\x01\0"}))
    assert clean(tmp_path, data, XLSX)[1]["xl/s.bin"] == b""


@pytest.mark.parametrize("kind", KINDS)
def test_charts_are_accepted(tmp_path: Path, kind: str) -> None:
    data = graphics.sample(kind, lambda parts: graphics.add_chart(parts, kind))
    assert clean(tmp_path, data, KINDS[kind])[0].removed == {}


# What LibreOffice does not draw is counted


def test_equations_are_counted(tmp_path: Path) -> None:
    data = graphics.sample(
        "docx", lambda parts: graphics.insert(parts, "word/document.xml", graphics.EQUATION * 2)
    )
    assert clean(tmp_path, data)[0].removed == {"equations": 2}


@pytest.mark.parametrize(("fallback", "removed"), [("<a:p/>", {}), ("", {"equations": 1})])
def test_equations_with_a_replacement_are_not_counted(
    tmp_path: Path, fallback: str, removed: dict[str, int]
) -> None:
    xml = (
        f'<mc:AlternateContent {graphics.NAMES}><mc:Choice Requires="a14"><m:oMath/></mc:Choice>'
        f"<mc:Fallback>{fallback}</mc:Fallback></mc:AlternateContent>"
    )
    data = graphics.sample("pptx", lambda p: graphics.insert(p, graphics.HOSTS["pptx"], xml))
    assert clean(tmp_path, data, PPTX)[0].removed == removed


@pytest.mark.parametrize("kind", KINDS)
def test_new_chart_types_are_counted(tmp_path: Path, kind: str) -> None:
    chart = b'<cx:chartSpace xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex"/>'
    data = graphics.sample(kind, lambda parts: parts.update({"charts/chartEx1.xml": chart}))
    assert clean(tmp_path, data, KINDS[kind])[0].removed == {"charts": 1}


@pytest.mark.parametrize("kind", KINDS)
@pytest.mark.parametrize("drawing", [True, False])
def test_smart_art_without_its_drawing_is_counted(tmp_path: Path, kind: str, drawing: bool) -> None:
    data = graphics.sample(
        kind, lambda parts: graphics.add_smart_art(parts, kind, "x", drawing=drawing)
    )
    expected = {} if drawing else {"smartArt": 1}
    assert clean(tmp_path, data, KINDS[kind])[0].removed == expected


@pytest.mark.parametrize(
    "declared",
    [
        'encoding="UTF-7"',
        'encoding = "UTF-7"',
        "encoding\n=\t'utf-7'",
        'encoding ="utf-8-other"',
    ],
)
def test_a_part_in_another_encoding_is_never_copied_unread(tmp_path: Path, declared: str) -> None:
    # +AE8- is the letter O in UTF-7, so a search for the name finds nothing.
    body = f'<?xml version="1.0" {declared}?><document><+AE8-LEObject Type="Embed"/></document>'

    def replace(parts: dict[str, bytes]) -> None:
        parts["word/document.xml"] = body.encode("ascii")

    code, _ = refused(tmp_path, edit(samples.word(), replace))
    assert code in {"active-content-blocked", "corrupt-file"}
