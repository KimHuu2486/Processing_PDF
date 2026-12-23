"""Capability 54: remove active content and hidden data from a PDF.

docs/API.md states what is removed and what is kept. Keep both in step.
"""

from collections.abc import Iterator
from typing import TYPE_CHECKING, Any

from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext

if TYPE_CHECKING:
    from pikepdf import Pdf

# Anything else in these places is dropped, including what is not known today.
_CATALOG_KEYS = {
    "/Type", "/Version", "/Extensions", "/Pages", "/PageLabels", "/Names", "/Dests",
    "/ViewerPreferences", "/PageLayout", "/PageMode", "/Outlines", "/AcroForm", "/Lang",
    "/OutputIntents", "/MarkInfo", "/StructTreeRoot",
}  # fmt: skip
_TRAILER_KEYS = {"/Root", "/Size", "/ID", "/Encrypt"}
_SAFE_NAMED_ACTIONS = {"/NextPage", "/PrevPage", "/FirstPage", "/LastPage"}
_SAFE_SCHEMES = ("http://", "https://", "mailto:")

_ACTION_CATEGORY = {
    "/JavaScript": "javascript",
    "/Rendition": "multimedia",
    "/Movie": "multimedia",
    "/Sound": "multimedia",
    "/RichMediaExecute": "multimedia",
    "/GoTo3DView": "multimedia",
    **dict.fromkeys(
        ("/Launch", "/GoToR", "/GoToE", "/GoToDp", "/Thread", "/SubmitForm", "/ResetForm",
         "/ImportData", "/Hide", "/SetOCGState", "/Trans"),
        "actions",
    ),
}  # fmt: skip
_KEY_CATEGORY = {
    "/JS": "javascript",
    "/JavaScript": "javascript",
    "/EF": "embeddedFiles",
    "/RF": "embeddedFiles",
    "/AF": "embeddedFiles",
    "/EmbeddedFiles": "embeddedFiles",
    "/Collection": "embeddedFiles",
    "/XFA": "xfa",
    "/NeedsRendering": "xfa",
    "/Metadata": "metadata",
    "/Info": "metadata",
    "/LastModified": "metadata",
    "/PieceInfo": "privateData",
    "/Thumb": "privateData",
}
_EXTERNAL_KEYS = ("/F", "/FFilter", "/FDecodeParms", "/Ref", "/OPI")
_ANNOTATION_CATEGORY = {
    "/FileAttachment": "embeddedFiles",
    "/RichMedia": "multimedia",
    "/3D": "multimedia",
    "/Movie": "multimedia",
    "/Sound": "multimedia",
    "/Screen": "multimedia",
}
_CATEGORIES = (
    "javascript", "actions", "embeddedFiles", "multimedia", "xfa", "metadata", "privateData",
    "signatures", "hiddenLayers", "hiddenAnnotations", "externalReferences", "links",
)  # fmt: skip
_HIDDEN_FLAG = 2


class Options(NoOptions):
    removeLinks: bool = False
    """Also remove links to web and mail addresses."""


class _Cleaner:
    def __init__(self, pdf: "Pdf", remove_links: bool) -> None:
        self._pdf = pdf
        self._remove_links = remove_links
        self.removed = dict.fromkeys(_CATEGORIES, 0)
        self.structure_removed = False
        self.had_layers = False

    def clean(self) -> None:
        from pikepdf import Name

        from app import pdf as tools
        from app.pdf_layers import Visibility, flatten_layers

        root = self._pdf.Root
        for field in tools.signatures(self._pdf):
            self._blank(field.V)
            del field[Name.V]
            self.removed["signatures"] += 1

        self.had_layers = Name.OCProperties in root
        visibility = Visibility(root.get(Name.OCProperties))
        self.removed["hiddenLayers"] = flatten_layers(self._pdf)
        if self.removed["hiddenLayers"] and Name.StructTreeRoot in root:
            # Tags can repeat the text of what was removed.
            del root[Name.StructTreeRoot]
            self.structure_removed = True

        for page in self._pdf.pages:
            self._clean_annotations(page.obj, visibility)
        self._clean_catalog()
        for holder in list(self._dictionaries()):
            self._clean_dictionary(holder)

    def _dictionaries(self) -> Iterator[Any]:
        """Every dictionary of the document, however deeply nested."""
        from pikepdf import Array, Dictionary, Stream

        pending: list[Any] = [self._pdf.trailer, *self._pdf.objects]
        while pending:
            item = pending.pop()
            children: list[Any]
            if isinstance(item, (Dictionary, Stream)):
                yield item
                children = [item.get(key) for key in item.keys()]
            elif isinstance(item, Array):
                children = list(item)
            else:
                continue
            # Indirect children are in the list of objects already.
            pending += [
                child
                for child in children
                if isinstance(child, (Dictionary, Stream, Array)) and not child.is_indirect
            ]

    @staticmethod
    def _blank(holder: Any) -> None:
        """Empty a dictionary in place, so other references to it lead nowhere."""
        from pikepdf import Dictionary, Stream

        if isinstance(holder, Stream):
            holder.write(b"")
        if isinstance(holder, (Dictionary, Stream)):
            for key in list(holder.keys()):
                if key != "/Length":
                    del holder[key]

    def _clean_annotations(self, page: Any, visibility: Any) -> None:
        from pikepdf import Array, Dictionary, Name

        annotations = page.get(Name.Annots)
        if annotations is None:
            return
        kept = []
        for item in list(annotations) if isinstance(annotations, Array) else []:
            if not isinstance(item, Dictionary) or Name.Subtype not in item:
                continue
            subtype = str(item.Subtype)
            flags = item.get(Name.F, 0)
            category = _ANNOTATION_CATEGORY.get(subtype)
            if category is None and isinstance(flags, int) and flags & _HIDDEN_FLAG:
                category = None if subtype == "/Widget" else "hiddenAnnotations"
            if category is not None:
                self.removed[category] += 1
            elif visibility.shows(item.get(Name.OC)):
                kept.append(item)
                continue
            self._blank(item)
        if kept:
            page.Annots = Array(kept)
        else:
            del page[Name.Annots]

    def _clean_catalog(self) -> None:
        from pikepdf import Dictionary, Name

        root = self._pdf.Root
        names = root.get(Name.Names)
        if isinstance(names, Dictionary):
            for key in list(names.keys()):
                if key != "/Dests" and key not in _KEY_CATEGORY:
                    self.removed["privateData"] += 1
                    del names[key]
        elif names is not None:
            del root[Name.Names]
        if Name.OpenAction in root and not isinstance(root.OpenAction, Dictionary):
            self.removed["actions"] += 1
        for key in list(root.keys()):
            if key not in _CATALOG_KEYS and key not in _KEY_CATEGORY:
                if key not in ("/OCProperties", "/OpenAction", "/AA"):
                    self.removed["privateData"] += 1
                if key not in ("/OpenAction", "/AA"):
                    del root[key]
        form = root.get(Name.AcroForm)
        if isinstance(form, Dictionary):
            for name in (Name.SigFlags, Name.CO):
                if name in form:
                    del form[name]
        elif form is not None:
            del root[Name.AcroForm]
        trailer = self._pdf.trailer
        for key in list(trailer.keys()):
            if key not in _TRAILER_KEYS and key not in _KEY_CATEGORY:
                del trailer[key]
        if Name.ID in trailer and not self._pdf.is_encrypted:
            # The identifier would link the result to the original.
            del trailer[Name.ID]

    def _clean_dictionary(self, holder: Any) -> None:
        from pikepdf import Dictionary, Name, Stream

        category = self._action_category(holder)
        if category is not None:
            self.removed[category] += 1
            self._blank(holder)
            return
        action = holder.get(Name.A)
        if isinstance(action, (Dictionary, Stream)):
            category = self._action_category(action)
            if category is not None:
                self.removed[category] += 1
                self._blank(action)
            if not isinstance(action.get(Name.S), Name) and Name.O not in action:
                del holder[Name.A]
        if holder.get(Name.Type) in (Name.EmbeddedFile, Name.Filespec) and (
            isinstance(holder, Stream) or Name.EF in holder
        ):
            self.removed["embeddedFiles"] += 1
            self._blank(holder)
            return
        for key in ("/AA", "/OpenAction", "/PA"):
            if key in holder:
                del holder[key]
        if Name.S in holder and Name.Next in holder:
            del holder[Name.Next]
        for key, category in _KEY_CATEGORY.items():
            if key in holder:
                self.removed[category] += 1
                del holder[key]
        if self.had_layers and Name.OC in holder:
            del holder[Name.OC]
        if self.structure_removed and Name.StructParents in holder:
            del holder[Name.StructParents]
        if isinstance(holder, Stream):
            for key in _EXTERNAL_KEYS:
                if key in holder:
                    self.removed["externalReferences"] += 1
                    del holder[key]

    def _action_category(self, holder: Any) -> str | None:
        """The category of an action that must go, or None."""
        from pikepdf import Name, String

        kind = holder.get(Name.S)
        if not isinstance(kind, Name) or holder.get(Name.Type) == Name.StructElem:
            return None
        if kind == Name.URI:
            target = holder.get(Name.URI)
            address = str(target).strip().lower() if isinstance(target, String) else ""
            if not address.startswith(_SAFE_SCHEMES):
                return "actions"
            return "links" if self._remove_links else None
        if kind == Name.Named:
            return None if str(holder.get(Name.N)) in _SAFE_NAMED_ACTIONS else "actions"
        return _ACTION_CATEGORY.get(str(kind))


def run(ctx: ToolContext) -> dict[str, Any]:
    import pikepdf

    from app import pdf as tools
    from app.errors import ToolError

    options: Options = ctx.options
    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        damaged = tools.is_damaged(pdf)
        encrypted = pdf.is_encrypted
        cleaner = _Cleaner(pdf, options.removeLinks)
        cleaner.clean()
        digests = tools.content_digests(pdf)
        # Only objects that are still in use are written: earlier revisions,
        # unused objects and data after the end of the file are left behind.
        tools.save(pdf, ctx.output_path)
    tools.check_output(ctx, len(digests), digests)
    with tools.readable(), pikepdf.open(ctx.output_path, password=ctx.password or "") as result:
        again = _Cleaner(result, options.removeLinks)
        again.clean()
        if any(again.removed.values()):
            raise ToolError("validation-failed")
    return {
        "removed": cleaner.removed,
        "structureRemoved": cleaner.structure_removed,
        "layersFlattened": cleaner.had_layers,
        "inputDamaged": damaged,
        "encrypted": encrypted,
    }


TOOL = Tool(
    id="sanitize",
    capabilities=(54,),
    accepts=(PDF,),
    output=Output("sanitized.pdf", "application/pdf"),
    run=run,
    options=Options,
    accepts_password=True,
    network_isolation="preferred",
)
