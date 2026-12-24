"""Removes everything from an Office file that could reach outside of it.

Runs in the child before LibreOffice sees the file. LibreOffice also runs with
macros and links switched off, without network and, where possible, without
access to other files. This is the layer that does not depend on its settings.

Expects a file that has passed ``check_archive``. Never import this in the API
process.
"""

import re
import zipfile
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import IO, Any

from lxml import etree

from app.errors import ToolError
from app.filetypes import OOXML, XLSX, FileType

MAX_CELLS = 50_000
_MAX_XML_BYTES = 30 * 1024 * 1024
"""For one part that has to be taken apart. The tree needs several times that."""

_WEB_LINK = re.compile(r"(https?://|mailto:)", re.IGNORECASE)
_ELSEWHERE = re.compile(r"[:\\]|^//")
_ENCODINGS = ("ascii", "utf-16-le", "utf-16-be", "utf-32-le", "utf-32-be")
_DOCTYPE = tuple("<!DOCTYPE".encode(name) for name in _ENCODINGS)
# Letters with two marks, and those that Western fonts lack.
# A part without any of these is copied as it is.
_INTERESTING = (
    b"instr", b"Relationship", b"Types", b"worksheet", b"externalLink", b"sld",
    b"svg", b"definedName", b"formula", b"oleObj", b"OLEObject", b"objectEmbed",
    b"objectLink", b"altChunk", b"subDoc", b"ocx", b"oMath", b"/chartex",
    b"dataModel", b"absoluteAnchor",
)  # fmt: skip
_VIETNAMESE = re.compile("[\u1ea0-\u1ef9\u01a0\u01a1\u01af\u01b0]")

_ACTIVE_CONTENT = {"vbaproject": "macros", "macroenabled": "macros", "macrosheet": "macros",
                   "activex": "activex"}  # fmt: skip
_ACTIVE_RELATIONSHIPS = {
    "vbaproject": "macros",
    "xlmacrosheet": "macros",
    "xlintlmacrosheet": "macros",
    "control": "activex",
    "activexcontrolbinary": "activex",
    "oleobject": "embedded-object",
}
_UNWANTED_RELATIONSHIPS = {"afchunk", "subdocument", "connections", "querytable"}
# LibreOffice follows the ID in these elements whatever the relationship says it is.
_OBJECTS = ("oleObj", "oleObject", "OLEObject", "objectEmbed", "objectLink")
_IMPORTS = ("altChunk", "subDoc")

# Fields that only use the document itself. Others keep the result that was saved.
_SAFE_FIELDS = {
    "ADVANCE", "AUTHOR", "COMMENTS", "COMPARE", "CREATEDATE", "DATE", "DOCPROPERTY",
    "EDITTIME", "EQ", "FORMCHECKBOX", "FORMDROPDOWN", "FORMTEXT", "GOTOBUTTON", "HYPERLINK",
    "IF", "INDEX", "KEYWORDS", "LASTSAVEDBY", "LISTNUM", "MERGEFIELD", "NOTEREF", "NUMCHARS",
    "NUMPAGES", "NUMWORDS", "PAGE", "PAGEREF", "PRINTDATE", "QUOTE", "REF", "REVNUM",
    "SAVEDATE", "SECTION", "SECTIONPAGES", "SEQ", "SET", "STYLEREF", "SUBJECT", "SYMBOL",
    "TA", "TC", "TIME", "TITLE", "TOA", "TOC", "XE",
}  # fmt: skip
_FORMULA = re.compile(
    r"\b(DDE|WEBSERVICE|IMAGE|RTD|CALL|REGISTER(\.ID)?|EXEC|EVALUATE|INFO|CELL|HYPERLINK)\s*\("
    r"|\||\[\d+\]|://|file:",
    re.IGNORECASE,
)
# Anything else is taken apart and written again as UTF-8.
_PLAIN_XML = re.compile(
    rb"(\xef\xbb\xbf)?\s*<(?!\?xml[^>]*encoding(?!\s*=\s*[\"'](utf-8|us-ascii)[\"']))", re.I
)
_XML_START = re.compile(
    rb"(\xef\xbb\xbf)?\s*<|\xff\xfe|\xfe\xff|<\0|\0{1,3}<|\0\0(\xfe\xff|\xff\xfe)|\x4c\x6f\xa7\x94"
)
_MAIN_ROOT = re.compile(rb"<([\w.-]+:)?(document|workbook|presentation)\b")
_FOREIGN_URL = re.compile(r"url\(\s*['\"]?(?!#|data:image/)|@import", re.IGNORECASE)


@dataclass
class Prepared:
    removed: Counter[str] = field(default_factory=Counter)
    slides: int = 0
    vietnamese: bool = False


def prepare(
    source: Path, target: Path, file_type: FileType, *, fit_to_width: bool = False
) -> Prepared:
    """Write a clean copy. Raises when the file holds active content."""
    prepared = Prepared()
    with source.open("rb") as reader, target.open("wb") as writer:
        _Cleaner(prepared, file_type, fit_to_width).package(reader, writer)
    return prepared


def _parse(data: bytes) -> etree._Element:
    if len(data) > _MAX_XML_BYTES:
        raise ToolError("archive-too-large", {"maxPartBytes": _MAX_XML_BYTES})
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
    try:
        root = etree.fromstring(data, parser)
    except (etree.XMLSyntaxError, LookupError) as error:
        raise ToolError("corrupt-file") from error
    if root.getroottree().docinfo.doctype:
        raise ToolError("corrupt-file", {"reason": "doctype"})
    return root


def _elements(root: Any, *names: str) -> Any:
    """By local name, because there are two sets of namespaces."""
    return root.iter(*(f"{{*}}{name}" for name in names))


def _name(element: etree._Element) -> str:
    return str(etree.QName(element).localname)


def _attribute(element: etree._Element, name: str) -> tuple[str | bytes, str] | None:
    for key, value in element.attrib.items():
        if etree.QName(key).localname == name:
            return key, str(value)
    return None


def _remove(element: etree._Element) -> None:
    parent = element.getparent()
    if parent is not None:
        parent.remove(element)


def _has_replacement(element: etree._Element) -> bool:
    """Office stores a picture for programs that do not know the content."""
    choice = next(element.iterancestors("{*}Choice"), None)
    if choice is None:
        return False
    return any(len(item) > 0 for item in choice.itersiblings("{*}Fallback"))


def _is_safe_field(instruction: str) -> bool:
    words = instruction.split(None, 1)
    if not words:
        return True
    if words[0].upper() not in _SAFE_FIELDS and words[0][0] != "=":
        return False
    if words[0].upper() != "HYPERLINK" or len(words) == 1:
        return True
    target = words[1].lstrip()
    return target.startswith("\\") or bool(_WEB_LINK.match(target.lstrip('"“”')))


class _Cleaner:
    def __init__(
        self,
        prepared: Prepared,
        file_type: FileType,
        fit_to_width: bool = False,
        *,
        embedded: bool = False,
    ) -> None:
        self._prepared = prepared
        self._type = file_type
        self._fit_to_width = fit_to_width
        self._embedded = embedded
        self._cells = 0
        self._changes: dict[str, Callable[[etree._Element], None]] = {
            "Types": self._content_types,
            "Relationships": self._relationships,
            "worksheet": self._worksheet,
            "externalLink": self._external_links,
            "sld": self._slide,
            "svg": self._picture,
            "wsDr": self._sheet_drawing,
        }

    def package(self, reader: IO[bytes], writer: IO[bytes]) -> None:
        with (
            zipfile.ZipFile(reader) as source,
            zipfile.ZipFile(writer, "w", zipfile.ZIP_DEFLATED, compresslevel=1) as target,
        ):
            for info in source.infolist():
                if info.is_dir():
                    continue
                name = info.filename
                inner = next((t for t in OOXML if name.lower().endswith(t.extension)), None)
                if inner is not None and not self._embedded:
                    cleaner = _Cleaner(self._prepared, inner, embedded=True)
                    with source.open(info) as old, target.open(name, "w") as new:
                        cleaner.package(old, new)
                    continue
                data = source.read(info)
                if self._type is XLSX and name.lower().endswith(".bin"):
                    # LibreOffice reads it as a binary sheet, which is not checked here.
                    # Ordinary workbooks keep printer settings in such parts.
                    data = b""
                # By content: a relationship can point to a part with any name.
                data = self._part(data) if _XML_START.match(data) else data
                if name == self._type.required_parts[-1] and _MAIN_ROOT.search(data) is None:
                    raise ToolError("corrupt-file", {"reason": "no-content"})
                target.writestr(name, data)

    def _part(self, data: bytes) -> bytes:
        if any(mark in data for mark in _DOCTYPE):
            raise ToolError("corrupt-file", {"reason": "doctype"})
        # Other encodings can begin with the same byte, but contain zeros.
        is_plain = b"\0" not in data and _PLAIN_XML.match(data)
        if is_plain and not any(mark in data for mark in _INTERESTING):
            self._look_for_vietnamese(data.decode("utf-8", "ignore"))
            return data
        root = _parse(data)
        change = self._changes.get(_name(root))
        if change:
            change(root)
        if _name(root) == "ocx":
            raise ToolError("active-content-blocked", {"kind": "activex"})
        if _name(root) != "Types":
            self._objects(root)
            self._fields(root)
            self._formulas(root)
            if not self._embedded:
                self._count_losses(root)
        self._look_for_vietnamese(etree.tostring(root, encoding="unicode"))
        return bytes(etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True))

    def _look_for_vietnamese(self, text: str) -> None:
        if not self._prepared.vietnamese and _VIETNAMESE.search(text):
            self._prepared.vietnamese = True

    def _content_types(self, root: etree._Element) -> None:
        for element in _elements(root, "Override", "Default"):
            content = element.get("ContentType", "").lower()
            for mark, kind in _ACTIVE_CONTENT.items():
                # Templates declare the type for any .bin file without having one.
                if mark in content and _name(element) == "Override":
                    raise ToolError("active-content-blocked", {"kind": kind})

    def _relationships(self, root: etree._Element) -> None:
        for element in list(_elements(root, "Relationship")):
            kind = element.get("Type", "").rpartition("/")[2].lower()
            target = element.get("Target", "").strip()
            external = element.get("TargetMode") == "External" or bool(_ELSEWHERE.search(target))
            if external:
                if kind == "hyperlink" and _WEB_LINK.match(target):
                    continue
            elif kind in _ACTIVE_RELATIONSHIPS:
                raise ToolError("active-content-blocked", {"kind": _ACTIVE_RELATIONSHIPS[kind]})
            elif kind not in _UNWANTED_RELATIONSHIPS:
                continue
            _remove(element)
            self._prepared.removed["externalReferences"] += 1

    def _objects(self, root: etree._Element) -> None:
        for element in _elements(root, *_OBJECTS):
            linked = (
                _name(element) == "objectLink"
                or element.get("Type") == "Link"
                or element.get("link") is not None
                or element.find("{*}link") is not None
            )
            if not linked:
                raise ToolError("active-content-blocked", {"kind": "embedded-object"})
            # The saved picture stays. The ID could still lead to a part of the file.
            while found := _attribute(element, "id"):
                del element.attrib[found[0]]
        for element in list(_elements(root, *_IMPORTS)):
            _remove(element)
            self._prepared.removed["externalReferences"] += 1

    def _count_losses(self, root: etree._Element) -> None:
        """What LibreOffice leaves out without saying so."""
        # Equations need LibreOffice Math, which the image does not have.
        equations = sum(not _has_replacement(item) for item in _elements(root, "oMath"))
        if equations:
            self._prepared.removed["equations"] += equations
        space = etree.QName(root).namespace or ""
        if _name(root) == "chartSpace" and space.endswith("/chartex"):
            self._prepared.removed["charts"] += 1
        # Office stores a drawing of the result, and only that is shown reliably.
        if _name(root) == "dataModel" and root.find(".//{*}dataModelExt[@relId]") is None:
            self._prepared.removed["smartArt"] += 1

    def _sheet_drawing(self, root: etree._Element) -> None:
        # Excel fills a chart sheet whatever the size says; LibreOffice shows nothing at zero.
        for size in root.iterfind("{*}absoluteAnchor/{*}ext"):
            if size.get("cx") == "0" or size.get("cy") == "0":
                size.set("cx", "9300000")
                size.set("cy", "6070000")

    def _fields(self, root: etree._Element) -> None:
        # Fields nest and can span paragraphs. None marks a field past its instruction.
        open_fields: list[list[etree._Element] | None] = []
        for element in _elements(root, "fldSimple", "fldChar", "instrText", "delInstrText"):
            name = _name(element)
            if name == "fldSimple":
                found = _attribute(element, "instr")
                if found and not _is_safe_field(found[1]):
                    element.set(found[0], "")
                    self._prepared.removed["fields"] += 1
            elif name == "fldChar":
                kind = (_attribute(element, "fldCharType") or ("", ""))[1]
                if kind == "begin":
                    open_fields.append([])
                elif open_fields:
                    self._finish_field(open_fields[-1])
                    open_fields[-1] = None
                    if kind == "end":
                        open_fields.pop()
            elif open_fields and open_fields[-1] is not None:
                open_fields[-1].append(element)
            else:
                element.text = ""
        for instructions in open_fields:
            self._finish_field(instructions)

    def _finish_field(self, instructions: list[etree._Element] | None) -> None:
        if instructions and not _is_safe_field("".join(item.text or "" for item in instructions)):
            for item in instructions:
                item.text = ""
            self._prepared.removed["fields"] += 1

    def _worksheet(self, root: etree._Element) -> None:
        self._cells += sum(len(cell) > 0 for cell in _elements(root, "c"))
        if self._cells > MAX_CELLS:
            raise ToolError("archive-too-large", {"cells": self._cells, "maxCells": MAX_CELLS})
        # &Z prints the folder, which is internal to the server.
        for item in _elements(root, "oddHeader", "oddFooter", "evenHeader", "evenFooter",
                              "firstHeader", "firstFooter"):  # fmt: skip
            item.text = re.sub("&[Zz]", "", item.text or "")
        if self._fit_to_width:
            _fit_to_width(root)

    def _formulas(self, root: etree._Element) -> None:
        formulas = list(_elements(root, "f"))
        unsafe = [item for item in formulas if _FORMULA.search(item.text or "")]
        shared = {item.get("si") for item in unsafe} - {None}
        for item in formulas:
            if item in unsafe or item.get("si") in shared:
                _remove(item)
                self._prepared.removed["formulas"] += 1
        for item in _elements(root, "formula", "formula1", "formula2"):
            if _FORMULA.search(item.text or ""):
                item.text = "0"
                self._prepared.removed["formulas"] += 1
        for item in list(_elements(root, "definedName")):
            if _FORMULA.search(item.text or ""):
                _remove(item)
                self._prepared.removed["formulas"] += 1

    def _slide(self, _: etree._Element) -> None:
        self._prepared.slides += 1

    def _picture(self, root: etree._Element) -> None:
        for element in root.iter("*"):
            for key, value in list(element.attrib.items()):
                reference = etree.QName(key).localname == "href"
                local = str(value).strip().startswith(("#", "data:image/"))
                if (reference and not local) or _FOREIGN_URL.search(str(value)):
                    del element.attrib[key]
                    self._prepared.removed["externalReferences"] += 1
            if element.text and _FOREIGN_URL.search(element.text):
                element.text = ""
                self._prepared.removed["externalReferences"] += 1

    def _external_links(self, root: etree._Element) -> None:
        for item in list(_elements(root, "ddeLink", "oleLink")):
            _remove(item)
            self._prepared.removed["externalReferences"] += 1


def _fit_to_width(root: etree._Element) -> None:
    """Print all columns on one page, with as many pages as the rows need."""
    space = etree.QName(root).namespace
    if _name(root) != "worksheet":
        return
    properties = root.find(f"{{{space}}}sheetPr")
    if properties is None:
        properties = etree.Element(f"{{{space}}}sheetPr")
        root.insert(0, properties)
    setup = properties.find(f"{{{space}}}pageSetUpPr")
    if setup is None:
        setup = etree.SubElement(properties, f"{{{space}}}pageSetUpPr")
    setup.set("fitToPage", "1")
    page = root.find(f"{{{space}}}pageSetup")
    if page is None:
        page = etree.Element(f"{{{space}}}pageSetup")
        # The schema fixes the order; these are the elements that may come before.
        before = [item for name in ("pageMargins", "printOptions", "hyperlinks", "sheetData")
                  for item in root.findall(f"{{{space}}}{name}")]  # fmt: skip
        before[0].addnext(page)
    page.set("fitToWidth", "1")
    page.set("fitToHeight", "0")
    page.attrib.pop("scale", None)
