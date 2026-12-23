"""Puts charts, shapes, SmartArt and embedded objects into Office files.

Written as XML, because the libraries that make the other samples cannot make
most of these.
"""

import io
from collections.abc import Callable
from typing import Any

import docx
import openpyxl
from pptx import Presentation

from tests.office_samples import RELS, add_relationship, edit, png

A = "http://schemas.openxmlformats.org/drawingml/2006"
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
P = "http://schemas.openxmlformats.org/presentationml/2006/main"
S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
_TYPES = "application/vnd.openxmlformats-officedocument"
NAMES = (
    f'xmlns:a="{A}/main" xmlns:r="{RELS}" xmlns:w="{W}" xmlns:p="{P}" xmlns:mc="{MC}" '
    f'xmlns:wp="{A}/wordprocessingDrawing" xmlns:xdr="{A}/spreadsheetDrawing" xmlns:wps="{WPS}" '
    f'xmlns:c="{A}/chart" xmlns:dgm="{A}/diagram" xmlns:v="urn:schemas-microsoft-com:vml" '
    f'xmlns:o="urn:schemas-microsoft-com:office:office" '
    f'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
)
WIDTH, HEIGHT = 3600000, 1800000  # 10 cm by 5 cm

Parts = dict[str, bytes]
Change = Callable[[Parts], object]

HOSTS = {"docx": "word/document.xml", "pptx": "ppt/slides/slide1.xml", "xlsx": "xl/drawings/d.xml"}


def blank(kind: str) -> bytes:
    buffer = io.BytesIO()
    document: Any
    if kind == "docx":
        document = docx.Document()
        section = document.sections[0]
        section.header.paragraphs[0].text = "HEADERTEXT"
        section.footer.paragraphs[0].text = "FOOTERTEXT"
    elif kind == "pptx":
        document = Presentation()
        document.slides.add_slide(document.slide_layouts[6])
    else:
        document = openpyxl.Workbook()
        document.active["A1"] = "cell"
    document.save(buffer)
    return buffer.getvalue()


def rels_of(part: str) -> str:
    folder, _, name = part.rpartition("/")
    return f"{folder}/_rels/{name}.rels"


def relate(parts: Parts, host: str, kind: str, target: str, mode: str = "") -> str:
    """Add a relationship from one part to another and return its ID."""
    add_relationship(parts, rels_of(host), kind, target, mode)
    return "rIdX" + parts[rels_of(host)].decode().rpartition('Id="rIdX')[2].partition('"')[0]


def declare(parts: Parts, name: str, content: bytes, media_type: str) -> None:
    parts[name] = content
    parts["[Content_Types].xml"] = parts["[Content_Types].xml"].replace(
        b"</Types>",
        f'<Override PartName="/{name}" ContentType="{media_type}"/></Types>'.encode(),
    )


def insert(parts: Parts, host: str, xml: str) -> None:
    """At the end of the body, header, slide, master, layout or drawing."""
    if host.startswith("xl/drawings/") and host not in parts:
        root = f"<xdr:wsDr {NAMES}></xdr:wsDr>"
        declare(parts, host, root.encode(), f"{_TYPES}.drawing+xml")
        sheet = "xl/worksheets/sheet1.xml"
        name = relate(parts, sheet, "drawing", f"/{host}")
        element = f'<drawing xmlns:r="{RELS}" r:id="{name}"/></worksheet>'
        parts[sheet] = parts[sheet].replace(b"</worksheet>", element.encode())
    content = parts[host].decode()
    for mark in (
        "<w:sectPr",
        "</w:hdr>",
        "</w:ftr>",
        "</p:spTree>",
        "</xdr:wsDr>",
        "</c:userShapes>",
    ):
        if mark in content:
            before, _, after = content.rpartition(mark)
            parts[host] = (before + xml + mark + after).encode()
            return
    raise AssertionError(host)


def frame(kind: str, graphic: str, uri: str) -> str:
    """A graphic frame, as each format wants it."""
    inner = f'<a:graphic><a:graphicData uri="{uri}">{graphic}</a:graphicData></a:graphic>'
    if kind == "docx":
        return (
            f'<w:p {NAMES}><w:r><w:drawing><wp:inline><wp:extent cx="{WIDTH}" cy="{HEIGHT}"/>'
            f'<wp:docPr id="77" name="g"/>{inner}</wp:inline></w:drawing></w:r></w:p>'
        )
    space = "p" if kind == "pptx" else "xdr"
    content = (
        f'<{space}:graphicFrame {NAMES} macro=""><{space}:nvGraphicFramePr>'
        f'<{space}:cNvPr id="77" name="g"/><{space}:cNvGraphicFramePr/>'
        f"{'<p:nvPr/>' if space == 'p' else ''}</{space}:nvGraphicFramePr>"
        f'<{space}:xfrm><a:off x="900000" y="900000"/><a:ext cx="{WIDTH}" cy="{HEIGHT}"/>'
        f"</{space}:xfrm>{inner}</{space}:graphicFrame>"
    )
    if kind == "pptx":
        return content.replace(' macro=""', "")
    return anchor(content)


def anchor(content: str) -> str:
    return (
        f"<xdr:twoCellAnchor {NAMES}><xdr:from><xdr:col>1</xdr:col><xdr:colOff>0</xdr:colOff>"
        "<xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col>"
        "<xdr:colOff>0</xdr:colOff><xdr:row>17</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>"
        f"{content}<xdr:clientData/></xdr:twoCellAnchor>"
    )


# Charts


def chart_xml(colours: tuple[str, str] = ("FF0000", "0000FF"), extra: str = "") -> str:
    def series(index: int, colour: str) -> str:
        points = "".join(
            f'<c:pt idx="{i}"><c:v>{value}</c:v></c:pt>' for i, value in enumerate((3, 5, 4))
        )
        return (
            f'<c:ser><c:idx val="{index}"/><c:order val="{index}"/><c:tx><c:strRef>'
            f'<c:f>Sheet1!$A$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0">'
            f"<c:v>Series{index}</c:v></c:pt></c:strCache></c:strRef></c:tx>"
            f'<c:spPr><a:solidFill><a:srgbClr val="{colour}"/></a:solidFill></c:spPr>'
            f'<c:val><c:numLit><c:ptCount val="3"/>{points}</c:numLit></c:val></c:ser>'
        )

    return (
        f"<c:chartSpace {NAMES}><c:chart><c:plotArea><c:layout/><c:barChart>"
        '<c:barDir val="col"/><c:grouping val="clustered"/>'
        f"{series(0, colours[0])}{series(1, colours[1])}"
        '<c:axId val="1"/><c:axId val="2"/></c:barChart>'
        '<c:catAx><c:axId val="1"/><c:scaling/><c:axPos val="b"/><c:crossAx val="2"/></c:catAx>'
        '<c:valAx><c:axId val="2"/><c:scaling/><c:axPos val="l"/><c:crossAx val="1"/></c:valAx>'
        f'</c:plotArea><c:legend><c:legendPos val="r"/></c:legend></c:chart>{extra}</c:chartSpace>'
    )


def folder_of(kind: str) -> str:
    return {"docx": "word", "pptx": "ppt", "xlsx": "xl"}[kind]


def add_chart(parts: Parts, kind: str, host: str | None = None, xml: str = "") -> str:
    """Return the name of the chart part."""
    host = host or HOSTS[kind]
    name = f"{folder_of(kind)}/charts/chart1.xml"
    declare(parts, name, (xml or chart_xml()).encode(), f"{_TYPES}.drawingml.chart+xml")
    if kind == "xlsx":
        insert(parts, host, "")
    ident = relate(parts, host, "chart", f"/{name}")
    insert(parts, host, frame(kind, f'<c:chart r:id="{ident}"/>', f"{A}/chart"))
    return name


# Shapes


def _box(colour: str) -> str:
    return (
        f'<a:xfrm><a:off x="900000" y="900000"/><a:ext cx="{WIDTH}" cy="{HEIGHT}"/></a:xfrm>'
        '<a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>'
        f'<a:solidFill><a:srgbClr val="{colour}"/></a:solidFill>'
    )


def shape(kind: str, text: str, colour: str = "0000FF") -> str:
    """A filled shape with text on it."""
    if kind == "docx":
        inner = (
            f"<wps:wsp><wps:cNvSpPr/><wps:spPr>{_box(colour)}</wps:spPr><wps:txbx>"
            f"<w:txbxContent><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:txbxContent></wps:txbx>"
            "<wps:bodyPr/></wps:wsp>"
        )
        drawing = frame(kind, inner, WPS)
        return drawing.replace(
            "<w:drawing>", '<mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>'
        ).replace(
            "</w:drawing>",
            "</w:drawing></mc:Choice><mc:Fallback><w:t>FALLBACK</w:t></mc:Fallback>"
            "</mc:AlternateContent>",
        )
    space = "p" if kind == "pptx" else "xdr"
    content = (
        f'<{space}:sp {NAMES}><{space}:nvSpPr><{space}:cNvPr id="78" name="s"/><{space}:cNvSpPr/>'
        f"{'<p:nvPr/>' if space == 'p' else ''}</{space}:nvSpPr>"
        f"<{space}:spPr>{_box(colour)}</{space}:spPr><{space}:txBody><a:bodyPr/>"
        f"<a:p><a:r><a:t>{text}</a:t></a:r></a:p></{space}:txBody></{space}:sp>"
    )
    return content if kind == "pptx" else anchor(content)


def text_box(kind: str, text: str) -> str:
    """Without filling. In Word in the old form, which files made by others often use."""
    if kind == "docx":
        return (
            f'<w:p {NAMES}><w:r><w:pict><v:shape style="width:200pt;height:60pt" '
            'type="#_x0000_t202" path="m,l,21600r21600,l21600,xe"><v:textbox><w:txbxContent>'
            f"<w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape>"
            "</w:pict></w:r></w:p>"
        )
    space = "p" if kind == "pptx" else "xdr"
    filled = shape(kind, text)
    return filled.replace(
        '<a:solidFill><a:srgbClr val="0000FF"/></a:solidFill>', "<a:noFill/>"
    ).replace(f"<{space}:cNvSpPr/>", f'<{space}:cNvSpPr txBox="1"/>')


# SmartArt


def add_smart_art(parts: Parts, kind: str, text: str, *, drawing: bool = True) -> None:
    """With the drawing that Office stores next to it, or only as data."""
    host = HOSTS[kind]
    if kind == "xlsx":
        insert(parts, host, "")
    folder = f"{folder_of(kind)}/diagrams"
    extension = (
        '<dgm:extLst><a:ext uri="http://schemas.microsoft.com/office/drawing/2008/diagram">'
        '<dsp:dataModelExt xmlns:dsp="http://schemas.microsoft.com/office/drawing/2008/diagram" '
        'relId="DRAWING" minVer="http://schemas.openxmlformats.org/drawingml/2006/diagram"/>'
        "</a:ext></dgm:extLst>"
    )
    if drawing:
        content = (
            '<dsp:drawing xmlns:dsp="http://schemas.microsoft.com/office/drawing/2008/diagram" '
            f'{NAMES}><dsp:spTree><dsp:nvGrpSpPr><dsp:cNvPr id="0" name=""/><dsp:cNvGrpSpPr/>'
            '</dsp:nvGrpSpPr><dsp:grpSpPr/><dsp:sp modelId="{1}"><dsp:nvSpPr>'
            '<dsp:cNvPr id="0" name=""/><dsp:cNvSpPr/></dsp:nvSpPr>'
            f"<dsp:spPr>{_box('0000FF').replace('900000', '0')}</dsp:spPr><dsp:txBody><a:bodyPr/>"
            f"<a:p><a:r><a:t>{text}</a:t></a:r></a:p></dsp:txBody></dsp:sp></dsp:spTree>"
            "</dsp:drawing>"
        )
        declare(
            parts, f"{folder}/drawing1.xml", content.encode(),
            "application/vnd.ms-office.drawingml.diagramDrawing+xml",
        )  # fmt: skip
        ident = relate(
            parts, host, "http://schemas.microsoft.com/office/2007/relationships/diagramDrawing",
            f"/{folder}/drawing1.xml",
        )  # fmt: skip
        extension = extension.replace("DRAWING", ident)
    else:
        extension = ""
    data = (
        f'<dgm:dataModel {NAMES}><dgm:ptLst><dgm:pt modelId="0" type="doc"><dgm:prSet/><dgm:spPr/>'
        '</dgm:pt><dgm:pt modelId="1"><dgm:prSet/><dgm:spPr/><dgm:t><a:bodyPr/><a:p><a:r>'
        f"<a:t>{text}</a:t></a:r></a:p></dgm:t></dgm:pt></dgm:ptLst><dgm:cxnLst>"
        '<dgm:cxn modelId="2" srcId="0" destId="1" srcOrd="0" destOrd="0"/></dgm:cxnLst>'
        f"<dgm:bg/><dgm:whole/>{extension}</dgm:dataModel>"
    )
    layout = (
        f'<dgm:layoutDef {NAMES} uniqueId="x"><dgm:layoutNode name="d"><dgm:alg type="lin"/>'
        '<dgm:shape/><dgm:presOf/><dgm:forEach axis="ch" ptType="node"><dgm:layoutNode name="n">'
        '<dgm:alg type="tx"/><dgm:shape type="rect"/><dgm:presOf axis="desOrSelf" ptType="node"/>'
        "</dgm:layoutNode></dgm:forEach></dgm:layoutNode></dgm:layoutDef>"
    )
    style = f'<dgm:styleDef {NAMES} uniqueId="x"/>'
    colours = f'<dgm:colorsDef {NAMES} uniqueId="x"/>'
    idents = ""
    for mark, name, content in (
        ("dm", "diagramData", data), ("lo", "diagramLayout", layout),
        ("qs", "diagramQuickStyle", style), ("cs", "diagramColors", colours),
    ):  # fmt: skip
        part = f"{folder}/{mark}1.xml"
        declare(parts, part, content.encode(), f"{_TYPES}.drawingml.{name}+xml")
        idents += f' r:{mark}="{relate(parts, host, name, f"/{part}")}"'
    insert(parts, host, frame(kind, f"<dgm:relIds{idents}/>", f"{A}/diagram"))


EQUATION = f"<w:p {NAMES}><m:oMath><m:r><m:t>x=12345</m:t></m:r></m:oMath></w:p>"


# Embedded objects


def add_object(
    parts: Parts, kind: str, content: bytes, *, host: str | None = None,
    relationship: str = "oleObject", name: str = "object1.bin",
    program: str = "Word.Document.12", picture: bool = False,
) -> None:  # fmt: skip
    """An embedded object at any place, under any name and type of relationship."""
    sheet = "xl/worksheets/sheet1.xml"
    host = host or (sheet if kind == "xlsx" else HOSTS[kind])
    part = f"{folder_of(kind)}/embeddings/{name}"
    declare(parts, part, content, "application/octet-stream")
    ident = relate(parts, host, relationship, f"/{part}")
    if kind == "xlsx" and host == sheet:
        vml = (
            f'<xml {NAMES} xmlns:x="urn:schemas-microsoft-com:office:excel">'
            '<v:shape id="_x0000_s1025" type="#_x0000_t75" style="width:300pt;height:150pt">'
            '<x:ClientData ObjectType="Pict"><x:Anchor>1,0,3,0,6,0,17,0</x:Anchor>'
            "</x:ClientData></v:shape></xml>"
        )
        declare(parts, "xl/drawings/v.vml", vml.encode(), f"{_TYPES}.vmlDrawing")
        legacy = relate(parts, sheet, "vmlDrawing", "/xl/drawings/v.vml")
        element = (
            f'<legacyDrawing xmlns:r="{RELS}" r:id="{legacy}"/><oleObjects xmlns:r="{RELS}">'
            f'<oleObject progId="{program}" shapeId="1025" r:id="{ident}"/></oleObjects>'
        )
        parts[sheet] = parts[sheet].replace(b"</worksheet>", f"{element}</worksheet>".encode())
        return
    if kind == "docx":
        image = ""
        if picture:
            parts["word/media/o.png"] = png()
            image = f'<v:imagedata r:id="{relate(parts, host, "image", "/word/media/o.png")}"/>'
        insert(
            parts, host,
            f'<w:p {NAMES}><w:r><w:object><v:shape id="_x0000_i1025" '
            f'style="width:300pt;height:150pt">{image}</v:shape><o:OLEObject Type="Embed" '
            f'ProgID="{program}" ShapeID="_x0000_i1025" DrawAspect="Content" ObjectID="_1" '
            f'r:id="{ident}"/></w:object></w:r></w:p>',
        )  # fmt: skip
        return
    element = (
        f'<p:oleObj name="o" r:id="{ident}" imgW="{WIDTH}" imgH="{HEIGHT}" progId="{program}">'
        "<p:embed/></p:oleObj>"
    )
    insert(
        parts,
        host,
        frame(kind, element, "http://schemas.openxmlformats.org/presentationml/2006/ole"),
    )


def sample(kind: str, change: Change) -> bytes:
    return edit(blank(kind), change)
