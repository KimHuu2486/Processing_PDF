"""Removes hidden optional content ("layers") and flattens the visible rest.

A layer counts as hidden when the document's default configuration turns it
off. Only painting is removed from hidden sections. Instructions that change
the graphics state stay, because they also apply to the content that follows.
"""

from collections.abc import Iterable
from typing import Any

import pikepdf
from pikepdf import Array, Dictionary, Name, Object, Operator, Pdf, Stream

_PATH = {"m", "l", "c", "v", "y", "h", "re"}
_CLIP = {"W", "W*"}
_PAINT = {"S", "s", "f", "F", "f*", "B", "B*", "b", "b*", "n"}
_SHOW = {"Tj", "TJ", "sh", "Do", "INLINE IMAGE", "MP", "DP"}
_RESOURCES = ("Font", "XObject", "Pattern", "Shading", "ColorSpace", "ExtGState", "Properties")
_MAX_EXPRESSION_DEPTH = 20


def _items(value: Any) -> list[Any]:
    return list(value) if isinstance(value, Array) else []


def _entry(holder: Any, key: str) -> Any:
    return holder.get(Name("/" + key)) if isinstance(holder, (Dictionary, Stream)) else None


class Visibility:
    """The state of each layer in the default configuration."""

    def __init__(self, properties: Any) -> None:
        config = _entry(properties, "D")
        groups = {item.objgen for item in _items(_entry(properties, "OCGs")) if _is_dict(item)}
        off = {item.objgen for item in _items(_entry(config, "OFF")) if _is_dict(item)}
        if _entry(config, "BaseState") == Name.OFF:
            shown = {item.objgen for item in _items(_entry(config, "ON")) if _is_dict(item)}
            off = groups - shown
        self.hidden = off

    def shows(self, content: Any, depth: int = 0) -> bool:
        """Whether content that belongs to a group or a membership is visible."""
        if not _is_dict(content):
            return True
        if content.get(Name.Type) != Name.OCMD:
            return content.objgen not in self.hidden
        expression = content.get(Name.VE)
        if isinstance(expression, Array):
            return self._evaluate(expression, depth)
        members = content.get(Name.OCGs)
        states = [
            self.shows(item, depth + 1)
            for item in ([members] if _is_dict(members) else _items(members))
            if _is_dict(item) and item.get(Name.Type) != Name.OCMD
        ]
        if not states:
            return True
        match str(content.get(Name.P, "/AnyOn")):
            case "/AllOn":
                return all(states)
            case "/AnyOff":
                return not all(states)
            case "/AllOff":
                return not any(states)
            case _:
                return any(states)

    def _evaluate(self, expression: Any, depth: int) -> bool:
        if not isinstance(expression, Array):
            return self.shows(expression, depth + 1)
        if depth > _MAX_EXPRESSION_DEPTH or len(expression) < 2:
            return True
        values = [self._evaluate(item, depth + 1) for item in _items(expression)[1:]]
        match str(expression[0]):
            case "/Not":
                return not values[0]
            case "/And":
                return all(values)
            case _:
                return any(values)


def _is_dict(value: Any) -> bool:
    return isinstance(value, Dictionary)


class _ContentFilter:
    """Copies page instructions without the painting of hidden sections."""

    def __init__(self, visibility: Visibility, properties: Any, xobjects: Any) -> None:
        self._visibility = visibility
        self._properties = properties
        self._xobjects = xobjects
        self._sections: list[str] = []
        self._hidden_depth = 0
        self._path: list[Any] = []
        self._clips = False
        self._visible_path = False
        self.output: list[Any] = []
        self.changed = False
        self.names: set[str] = set()

    def feed(self, instructions: Iterable[Any]) -> None:
        for item in instructions:
            operator = str(item.operator)
            if operator in ("BDC", "BMC"):
                self._begin(item, operator)
            elif operator == "EMC":
                self._end(item)
            elif self._hidden_depth:
                self.changed = True
                self._hidden(item, operator)
            elif operator == "Do" and not self._draws(item):
                self.changed = True
            else:
                if operator in _PATH:
                    self._visible_path = True
                elif operator in _PAINT:
                    self._visible_path = False
                self._emit(item)
        self._flush()

    def _emit(self, item: Any) -> None:
        self.output.append(item)
        for operand in item.operands:
            if isinstance(operand, Name):
                self.names.add(str(operand))

    def _command(self, operator: str, *operands: Any) -> None:
        self._emit(pikepdf.ContentStreamInstruction(list(operands), Operator(operator)))

    def _draws(self, item: Any) -> bool:
        target = _entry(self._xobjects, str(item.operands[0])[1:]) if item.operands else None
        return self._visibility.shows(_entry(target, "OC"))

    def _begin(self, item: Any, operator: str) -> None:
        operands = list(item.operands)
        if operator == "BDC" and operands and operands[0] == Name.OC:
            group = operands[1] if len(operands) > 1 else None
            if isinstance(group, Name):
                group = _entry(self._properties, str(group)[1:])
            hidden = not self._visibility.shows(group)
            self._sections.append("hidden" if hidden else "layer")
            self._hidden_depth += hidden
            self.changed = True
        elif self._hidden_depth:
            self._sections.append("dropped")
        else:
            self._sections.append("kept")
            self._emit(item)

    def _end(self, item: Any) -> None:
        section = self._sections.pop() if self._sections else "kept"
        if section == "kept":
            self._emit(item)
        elif section == "hidden":
            self._hidden_depth -= 1
            if not self._hidden_depth:
                self._flush()

    def _flush(self) -> None:
        for item in self._path:
            self._emit(item)
            self._visible_path = True
        self._path, self._clips = [], False

    def _hidden(self, item: Any, operator: str) -> None:
        if operator in _PATH or operator in _CLIP:
            self._path.append(item)
            self._clips = self._clips or operator in _CLIP
        elif operator in _PAINT:
            if self._clips:
                self._flush()
            if self._visible_path:
                self._command("n")
            self._path, self._clips, self._visible_path = [], False, False
        elif operator == "'":
            self._command("T*")
        elif operator == '"':
            operands = list(item.operands)
            if len(operands) == 3:
                self._command("Tw", operands[0])
                self._command("Tc", operands[1])
            self._command("T*")
        elif operator not in _SHOW:
            self._emit(item)


def flatten_layers(pdf: Pdf) -> int:
    """Apply the default configuration for good. Return the number of hidden layers."""
    properties = pdf.Root.get(Name.OCProperties)
    if not _is_dict(properties):
        return 0
    visibility = Visibility(properties)
    pages = [page.obj for page in pdf.pages]
    resources = [_page_resources(page) for page in pages]
    # Forms without resources use those of the page that draws them.
    shared: dict[str, dict[str, Any]] = {"Properties": {}, "XObject": {}}
    for item in resources:
        for kind, known in shared.items():
            category = _entry(item, kind)
            for key in category.keys() if _is_dict(category) else ():
                known.setdefault(key, category[key])
    fallback = Dictionary({f"/{kind}": Dictionary(known) for kind, known in shared.items()})

    names: list[tuple[Object, Any, set[str]]] = []
    loose_names: set[str] = set()
    for page, own in zip(pages, resources, strict=True):
        content = _filter(pikepdf.parse_content_stream(pikepdf.Page(page)), visibility, own)
        if content.changed:
            page.Contents = pdf.make_stream(pikepdf.unparse_content_stream(content.output))
        names.append((page, own, content.names))
    for stream in _content_objects(pdf):
        own = stream.get(Name.Resources)
        if not visibility.shows(stream.get(Name.OC)):
            stream.write(b"")
            if own is not None:
                del stream[Name.Resources]
            continue
        parsed = pikepdf.parse_content_stream(stream)
        content = _filter(parsed, visibility, own if _is_dict(own) else fallback)
        if content.changed:
            stream.write(pikepdf.unparse_content_stream(content.output))
        if _is_dict(own):
            names.append((stream, own, content.names))
        else:
            loose_names |= content.names

    if visibility.hidden:
        for page in pages:
            _drop_inherited_resources(page)
        for holder, own, used in names:
            if _is_dict(own):
                holder.Resources = _only_used(own, used | loose_names)
    return len(visibility.hidden)


def _filter(instructions: Iterable[Any], visibility: Visibility, resources: Any) -> _ContentFilter:
    content = _ContentFilter(
        visibility, _entry(resources, "Properties"), _entry(resources, "XObject")
    )
    content.feed(instructions)
    return content


def _content_objects(pdf: Pdf) -> list[Any]:
    """Forms and tiling patterns. Annotation appearances are forms too."""
    return [
        item
        for item in pdf.objects
        if isinstance(item, Stream)
        and (item.get(Name.Subtype) == Name.Form or item.get(Name.PatternType) == 1)
    ]


def _ancestors(page: Any) -> list[Any]:
    nodes = [page]
    while len(nodes) < 100 and _is_dict(parent := nodes[-1].get(Name.Parent)):
        nodes.append(parent)
    return nodes


def _page_resources(page: Any) -> Any:
    for node in _ancestors(page):
        if _is_dict(own := node.get(Name.Resources)):
            return own
    return None


def _drop_inherited_resources(page: Any) -> None:
    for node in _ancestors(page)[1:]:
        if Name.Resources in node:
            del node[Name.Resources]


def _only_used(resources: Any, used: set[str]) -> Dictionary:
    """A copy that lists only what the content names, so the rest is not written."""
    result = Dictionary()
    for key in resources.keys():
        category = resources[key]
        if key[1:] in _RESOURCES and _is_dict(category):
            category = Dictionary(
                {name: category[name] for name in category.keys() if name in used}
            )
        result[Name(key)] = category
    return result
