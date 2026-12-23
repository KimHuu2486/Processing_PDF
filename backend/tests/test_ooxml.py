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


@pytest.mark.parametrize("encoding", ["utf-8", "utf-16"])
def test_document_type_declarations_are_refused(tmp_path: Path, encoding: str) -> None:
    text = f'<?xml version="1.0" encoding="{encoding}"?><!DOCTYPE a [<!ENTITY b "c">]><a>&b;</a>'
    data = edit(samples.word(), lambda parts: parts.update({"word/x.xml": text.encode(encoding)}))
    assert refused(tmp_path, data)[0] == "corrupt-file"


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
