"""Removes hidden optional content ("layers") and flattens the visible rest.

A layer counts as hidden when a viewer that follows ISO 32000 does not show it
after opening the document, at a magnification of 100%. Only painting is
removed from hidden sections. Instructions that change the graphics state stay
if later content depends on them.
"""

from collections.abc import Callable, Iterable, Iterator
from typing import Any

import pikepdf
from pikepdf import Array, Dictionary, Name, Object, Operator, Pdf, Stream

_PATH = {"m", "l", "c", "v", "y", "h", "re"}
_CLIP = {"W", "W*"}
_PAINT = {"S", "s", "f", "F", "f*", "B", "B*", "b", "b*", "n"}
_TEXT = {"Tj", "TJ", "'", '"'}
_SHOW = {"Tj", "TJ", "sh", "Do", "INLINE IMAGE", "MP", "DP"}
# The parts of the graphics state that an instruction replaces.
_SETS = {
    "g": ("fill space", "fill"),
    "rg": ("fill space", "fill"),
    "k": ("fill space", "fill"),
    "cs": ("fill space", "fill"),
    "sc": ("fill",),
    "scn": ("fill",),
    "G": ("stroke space", "stroke"),
    "RG": ("stroke space", "stroke"),
    "K": ("stroke space", "stroke"),
    "CS": ("stroke space", "stroke"),
    "SC": ("stroke",),
    "SCN": ("stroke",),
    "Tf": ("font",),
}
_STATE = {"fill space", "fill", "stroke space", "stroke", "font", "other"}
# Where an instruction looks up the names it uses.
_CATEGORY = {
    "Do": "XObject",
    "Tf": "Font",
    "gs": "ExtGState",
    "cs": "ColorSpace",
    "CS": "ColorSpace",
    "sh": "Shading",
    "scn": "Pattern",
    "SCN": "Pattern",
    "BDC": "Properties",
    "DP": "Properties",
    "INLINE IMAGE": "ColorSpace",
}
_RESOURCES = ("Font", "XObject", "Pattern", "Shading", "ColorSpace", "ExtGState", "Properties")
_MAX_DEPTH = 20

Lookup = Callable[[str, str], Any]


def _items(value: Any) -> list[Any]:
    return list(value) if isinstance(value, Array) else []


def _entry(holder: Any, key: str) -> Any:
    return holder.get(Name("/" + key)) if isinstance(holder, (Dictionary, Stream)) else None


def _is_dict(value: Any) -> bool:
    return isinstance(value, Dictionary)


def _groups(value: Any) -> set[tuple[int, int]]:
    """Layers are told apart by their object number, so direct ones cannot be meant."""
    return {item.objgen for item in _items(value) if _is_dict(item) and item.is_indirect}


def _intents(holder: Any) -> set[str]:
    value = _entry(holder, "Intent")
    if isinstance(value, Name):
        return {str(value)}
    if isinstance(value, Array):
        return {str(item) for item in _items(value) if isinstance(item, Name)}
    return {"/View"}


class _UndecidableError(Exception):
    """The membership refers to itself or is nested too deeply."""


class Visibility:
    """The state of each layer in the default configuration, when viewed."""

    def __init__(self, properties: Any) -> None:
        config = _entry(properties, "D")
        members = _items(_entry(properties, "OCGs"))
        off = _groups(_entry(config, "OFF"))
        if _entry(config, "BaseState") == Name.OFF:
            off |= _groups(_entry(properties, "OCGs")) - _groups(_entry(config, "ON"))
        by_number = {item.objgen: item for item in members if _is_dict(item) and item.is_indirect}
        for number, state in self._automatic(config, by_number).items():
            if state:
                off.discard(number)
            else:
                off.add(number)
        # A layer for another purpose has no effect on what is shown.
        wanted = _intents(config)
        if "/All" not in wanted:
            off = {
                number
                for number in off
                if number not in by_number or _intents(by_number[number]) & (wanted | {"/All"})
            }
        self.hidden = off

    @staticmethod
    def _automatic(config: Any, groups: dict[Any, Any]) -> dict[Any, bool]:
        """The states that the document asks a viewer to derive from usage settings."""
        states: dict[Any, bool] = {}
        for rule in _items(_entry(config, "AS")):
            if _entry(rule, "Event") != Name.View:
                continue
            for number in _groups(_entry(rule, "OCGs")):
                usage = _entry(groups.get(number), "Usage")
                for category in _items(_entry(rule, "Category")):
                    if isinstance(category, Name):
                        state = _recommended(usage, str(category)[1:])
                        if state is not None:
                            states[number] = states.get(number, True) and state
        return states

    def shows(self, content: Any) -> bool:
        """Whether content that belongs to a group or a membership is visible."""
        try:
            return self._shows(content, 0) is not False
        except _UndecidableError:
            return False

    def _shows(self, content: Any, depth: int) -> bool | None:
        """None for something that has no effect."""
        if depth > _MAX_DEPTH:
            raise _UndecidableError
        if not _is_dict(content):
            return None
        kind = content.get(Name.Type)
        is_membership = kind == Name.OCMD or (
            kind != Name.OCG and (Name.OCGs in content or Name.VE in content)
        )
        if not is_membership:
            return not content.is_indirect or content.objgen not in self.hidden
        expression = content.get(Name.VE)
        if isinstance(expression, Array) and len(expression) > 1:
            return self._evaluate(expression, depth + 1)
        members = content.get(Name.OCGs)
        found = [
            self._shows(item, depth + 1)
            for item in ([members] if _is_dict(members) else _items(members))
        ]
        states = [state for state in found if state is not None]
        if not states:
            return None
        match str(content.get(Name.P, "/AnyOn")):
            case "/AllOn":
                return all(states)
            case "/AnyOff":
                return not all(states)
            case "/AllOff":
                return not any(states)
            case _:
                return any(states)

    def _evaluate(self, expression: Any, depth: int) -> bool | None:
        if not isinstance(expression, Array):
            return self._shows(expression, depth + 1)
        if depth > _MAX_DEPTH:
            raise _UndecidableError
        found = [self._evaluate(item, depth + 1) for item in _items(expression)[1:]]
        values = [value for value in found if value is not None]
        if not values:
            return None
        match str(expression[0]):
            case "/Not":
                return not values[0]
            case "/And":
                return all(values)
            case _:
                return any(values)


def _recommended(usage: Any, category: str) -> bool | None:
    settings = _entry(usage, category)
    if category in ("View", "Print", "Export"):
        state = _entry(settings, f"{category}State")
        return None if state not in (Name.ON, Name.OFF) else bool(state == Name.ON)
    if category == "Zoom" and settings is not None:
        least, most = _entry(settings, "min"), _entry(settings, "max")
        return (least is None or least <= 1) and (most is None or most > 1)
    # Languages and users depend on who is looking.
    return None


class _ContentFilter:
    """Copies page instructions without the painting of hidden sections."""

    def __init__(self, visibility: Visibility, lookup: Lookup) -> None:
        self._visibility = visibility
        self._lookup = lookup
        self._sections: list[str] = []
        self._hidden_depth = 0
        self._path: list[Any] = []
        self._clips = False
        self._visible_path = False
        self.output: list[Any] = []
        # Positions in the output that come from hidden sections.
        self._leftovers: set[int] = set()
        self.changed = False
        self.dropped = False

    def feed(self, instructions: Iterable[Any]) -> None:
        for item in instructions:
            operator = str(item.operator)
            if operator in ("BDC", "BMC"):
                self._begin(item, operator)
            elif operator == "EMC":
                self._end(item)
            elif self._hidden_depth:
                self.changed = self.dropped = True
                self._hidden(item, operator)
            elif operator == "Do" and not self._draws(item):
                self.changed = self.dropped = True
            else:
                if operator in _PATH:
                    self._visible_path = True
                elif operator in _PAINT:
                    self._visible_path = False
                self.output.append(item)
        self._flush()
        self._drop_unused_state()

    def names(self) -> dict[str, set[str]]:
        """The resources that the remaining instructions use, by category."""
        found: dict[str, set[str]] = {}
        for item in self.output:
            category = _CATEGORY.get(str(item.operator))
            if category is None:
                continue
            operands = list(item.operands)
            if category == "ColorSpace" and isinstance(item, pikepdf.ContentStreamInlineImage):
                operands = [item.iimage.obj.get(Name.ColorSpace), item.iimage.obj.get(Name.CS)]
            elif category == "Properties":
                operands = operands[1:]
            used = {str(operand)[1:] for operand in operands if isinstance(operand, Name)}
            found.setdefault(category, set()).update(used)
        return found

    def _leave(self, item: Any) -> None:
        self._leftovers.add(len(self.output))
        self.output.append(item)

    def _command(self, operator: str, *operands: Any) -> None:
        self._leave(pikepdf.ContentStreamInstruction(list(operands), Operator(operator)))

    def _draws(self, item: Any) -> bool:
        name = item.operands[0] if item.operands else None
        target = self._lookup("XObject", str(name)[1:]) if isinstance(name, Name) else None
        return self._visibility.shows(_entry(target, "OC"))

    def _begin(self, item: Any, operator: str) -> None:
        operands = list(item.operands)
        if operator == "BDC" and operands and operands[0] == Name.OC:
            group = operands[1] if len(operands) > 1 else None
            if isinstance(group, Name):
                group = self._lookup("Properties", str(group)[1:])
            hidden = not self._visibility.shows(group)
            self._sections.append("hidden" if hidden else "layer")
            self._hidden_depth += hidden
            self.changed = True
        elif self._hidden_depth:
            self._sections.append("dropped")
        else:
            self._sections.append("kept")
            self.output.append(item)

    def _end(self, item: Any) -> None:
        section = self._sections.pop() if self._sections else "kept"
        if section == "kept":
            self.output.append(item)
        elif section == "hidden":
            self._hidden_depth -= 1
            if not self._hidden_depth:
                self._flush()

    def _flush(self) -> None:
        for item in self._path:
            self._leave(item)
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
            self._leave(item)

    def _drop_unused_state(self) -> None:
        """Hidden sections can select fonts or patterns that nothing visible uses.

        Reads backwards, so that `needed` holds what the content that follows
        takes from the state at this point.
        """
        if not self._leftovers:
            return
        needed: set[str] = set()
        outer: list[set[str]] = []
        kept = []
        for position in range(len(self.output) - 1, -1, -1):
            item = self.output[position]
            operator = str(item.operator)
            if operator == "Q":
                outer.append(needed)
                needed = set()
            elif operator == "q":
                # What the inner part does not set itself comes from outside.
                needed = needed | outer.pop() if outer else needed
            elif operator in _SETS or operator == "gs":
                parts = _SETS.get(operator, ("other",))
                if position in self._leftovers and not needed.intersection(parts):
                    continue
                if operator == "gs":
                    needed = set(_STATE)
                else:
                    needed = needed.difference(parts)
                    if len(parts) == 1 and operator != "Tf":
                        needed.add(f"{parts[0]} space")
            elif operator in _PAINT - {"n"} or operator in _TEXT or operator in _SHOW:
                needed = set(_STATE)
            kept.append(item)
        self.output = kept[::-1]


class _Frame:
    """Content that is being read, with the resources it brings along."""

    def __init__(self, resources: Any) -> None:
        self.resources: Any = resources if _is_dict(resources) else None
        # What was found in the resources of the content around it.
        self.borrowed: dict[tuple[str, str], Any] = {}


def _copy(value: Any) -> Dictionary:
    return Dictionary({key: value[key] for key in value.keys()})


def _identity(value: Any) -> Any:
    if not isinstance(value, Object):
        return None
    return value.objgen if value.is_indirect else value.unparse(resolved=False)


class _Flattener:
    """Follows everything that pages draw, with the resources that apply there.

    A form can use names of the page that draws it, so one form can need two
    versions. Changes are written at the end, because all versions start from
    the original.
    """

    def __init__(self, pdf: Pdf, visibility: Visibility) -> None:
        self._pdf = pdf
        self._visibility = visibility
        self._frames: list[_Frame] = []
        self._active: list[tuple[int, int]] = []
        self._versions: dict[tuple[int, int], list[tuple[dict[tuple[str, str], Any], Any]]] = {}
        self._writes: list[Callable[[], None]] = []
        self.dropped = False

    def run(self) -> None:
        pages = [page.obj for page in self._pdf.pages]
        inherited = [_page_resources(page) for page in pages]
        for page, resources in zip(pages, inherited, strict=True):
            self._read_page(page, resources)
        self._read_rest(inherited)
        for write in self._writes:
            write()
        if self._hides():
            for page in pages:
                for node in _ancestors(page)[1:]:
                    _discard(node, Name.Resources)

    def _hides(self) -> bool:
        """Whether there is anything that unused resources could still hold."""
        return self.dropped or bool(self._visibility.hidden)

    def _look_up(self, category: str, name: str) -> Any:
        found, place = None, -1
        for index in range(len(self._frames) - 1, -1, -1):
            found = _entry(_entry(self._frames[index].resources, category), name)
            if found is not None:
                place = index
                break
        for frame in self._frames[place + 1 :]:
            frame.borrowed[category, name] = _identity(found)
        return found

    def _read_page(self, page: Any, resources: Any) -> None:
        self._frames = [_Frame(resources)]
        content, own = self._read(pikepdf.parse_content_stream(pikepdf.Page(page)))

        def write() -> None:
            if content is not None:
                page.Contents = self._pdf.make_stream(content)
            if self._hides():
                page.Resources = own

        self._writes.append(write)
        for annotation in _items(page.get(Name.Annots)):
            for holder, key in _appearances(annotation):
                version = self._draw(holder[key])
                self._replace(holder, key, version)

    def _replace(self, holder: Any, key: str, version: Any) -> None:
        if version.objgen != holder[key].objgen:
            self._writes.append(lambda: holder.__setitem__(key, version))

    def _read(self, instructions: Iterable[Any]) -> tuple[bytes | None, Dictionary]:
        """The new content, if it changes, and resources with all it needs."""
        content = _ContentFilter(self._visibility, self._look_up)
        content.feed(instructions)
        self.dropped = self.dropped or content.dropped
        data = pikepdf.unparse_content_stream(content.output) if content.changed else None
        return data, self._resources(content.names())

    def _resources(self, names: dict[str, set[str]]) -> Dictionary:
        """Lists only what the content names, so the rest is not written."""
        result = Dictionary()
        own = self._frames[-1].resources
        for key in own.keys() if own is not None else ():
            if key[1:] not in _RESOURCES or not _is_dict(own[key]):
                result[key] = own[key]
        # These replace the plain color spaces without being named.
        listed = [frame.resources for frame in self._frames if frame.resources is not None]
        spaces = _entry(listed[-1], "ColorSpace") if listed else None
        for key in ("DefaultGray", "DefaultRGB", "DefaultCMYK"):
            if _entry(spaces, key) is not None:
                names.setdefault("ColorSpace", set()).add(key)
        for category, used in names.items():
            entries = Dictionary()
            for name in sorted(used):
                value = self._look_up(category, name)
                if value is not None:
                    entries[f"/{name}"] = self._follow(category, value)
            if entries.keys():
                result[f"/{category}"] = entries
        return result

    def _follow(self, category: str, value: Any) -> Any:
        if category in ("XObject", "Pattern"):
            if isinstance(value, Stream) and value.get(Name.Subtype) != Name.Image:
                return self._draw(value)
        elif category == "ExtGState":
            mask: Any = _entry(value, "SMask")
            group = _entry(mask, "G")
            if mask is not None and isinstance(group, Stream):
                version = self._draw(group)
                if version.objgen != group.objgen:
                    value = _copy(value)
                    value.SMask = _copy(mask)
                    value.SMask.G = version
        elif category == "Font" and _entry(value, "Subtype") == Name.Type3:
            return self._follow_font(value)
        return value

    def _follow_font(self, font: Any) -> Any:
        glyphs = _entry(font, "CharProcs")
        if not _is_dict(glyphs):
            return font
        versions = {
            key: self._draw(glyphs[key], font.get(Name.Resources))
            for key in glyphs.keys()
            if isinstance(glyphs[key], Stream)
        }
        if all(version.objgen == glyphs[key].objgen for key, version in versions.items()):
            return font
        copy = Dictionary({key: font[key] for key in font.keys() if key != "/Resources"})
        copy.CharProcs = Dictionary(versions)
        return self._pdf.make_indirect(copy)

    def _draw(self, stream: Any, resources: Any = None) -> Any:
        """The version of a form, pattern or glyph that belongs in this place."""
        number = stream.objgen
        if number in self._active or len(self._active) >= 100:
            return stream
        versions = self._versions.setdefault(number, [])
        for borrowed, version in versions:
            if all(_identity(self._look_up(*key)) == value for key, value in borrowed.items()):
                return version
        frame = _Frame(stream.get(Name.Resources, resources))
        self._frames.append(frame)
        self._active.append(number)
        hidden = not self._visibility.shows(stream.get(Name.OC))
        content, own = (
            (b"", Dictionary()) if hidden else self._read(pikepdf.parse_content_stream(stream))
        )
        self._active.pop()
        self._frames.pop()
        version = stream
        if versions:
            version = self._pdf.make_stream(stream.read_bytes() if content is None else content)
            for key in stream.keys():
                if key not in ("/Length", "/Filter", "/DecodeParms", "/Resources"):
                    version[key] = stream[key]
            version.Resources = own
        else:

            def write() -> None:
                if content is not None:
                    stream.write(content)
                if self._hides():
                    stream.Resources = own

            self._writes.append(write)
        versions.append((frame.borrowed, version))
        return version

    def _read_rest(self, resources: list[Any]) -> None:
        """Forms that no page draws, but that something else may still refer to."""
        known: dict[str, dict[str, Any]] = {f"/{kind}": {} for kind in _RESOURCES}
        for item in resources:
            for kind, listed in known.items():
                category = _entry(item, kind[1:])
                for key in category.keys() if _is_dict(category) else ():
                    # If pages differ, the layer that is hidden counts.
                    if key not in listed or not self._visibility.shows(category[key]):
                        listed[key] = category[key]
        everything = Dictionary({kind: Dictionary(listed) for kind, listed in known.items()})
        for stream in _content_objects(self._pdf):
            if stream.objgen not in self._versions:
                self._frames = [_Frame(everything)]
                self._draw(stream)


def _appearances(annotation: Any) -> Iterator[tuple[Any, str]]:
    drawings = _entry(annotation, "AP")
    for key in drawings.keys() if _is_dict(drawings) else ():
        if isinstance(drawings[key], Stream):
            yield drawings, key
        elif _is_dict(states := drawings[key]):
            yield from ((states, state) for state in states.keys()
                        if isinstance(states[state], Stream))  # fmt: skip


def _discard(holder: Any, key: Name) -> None:
    if key in holder:
        del holder[key]


def flatten_layers(pdf: Pdf) -> int:
    """Apply the default configuration for good. Return the number of hidden layers."""
    properties = pdf.Root.get(Name.OCProperties)
    if not _is_dict(properties):
        return 0
    visibility = Visibility(properties)
    flattener = _Flattener(pdf, visibility)
    flattener.run()
    # Content can also be hidden because a layer is shown.
    return len(visibility.hidden) or int(flattener.dropped)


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
