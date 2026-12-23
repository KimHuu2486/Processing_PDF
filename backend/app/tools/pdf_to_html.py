"""Capability 36: a PDF as one HTML file that needs nothing else."""

import base64
from collections.abc import Iterator
from html import escape
from typing import Any

from app.errors import ToolError
from app.filetypes import PDF
from app.tool import Output, Tool, ToolContext, ToolLimits

_MAX_RULES = 2000
"""For one page. More are the outlines of a drawing, not the lines of a table."""

_HEAD = """<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy"
 content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width">
<title>Document</title>
<style>
body{margin:0;background:#e5e7eb}
.page{position:relative;margin:12pt auto;background:#fff;overflow:hidden}
.page>*{position:absolute;margin:0}
p{white-space:pre;line-height:1.15}
.serif{font-family:"Times New Roman",Tinos,"Liberation Serif",serif}
.sans{font-family:Arial,Arimo,"Liberation Sans",sans-serif}
.mono{font-family:"Courier New",Cousine,"Liberation Mono",monospace}
</style></head><body>
"""


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import layout
    from app.pictures import cut_out, open_renderer

    ctx.stage("processing")
    without_text: list[int] = []
    pictures = lines = 0
    with (
        layout.open_pages(ctx) as pdf,
        open_renderer(ctx) as renderer,
        ctx.output_path.open("w", encoding="utf-8") as out,
    ):
        pages = len(pdf.pages)
        out.write(_HEAD)
        for index in range(pages):
            page = layout.read_page(pdf, index, tables=False, rules=True)
            out.write(f'<div class="page" style="width:{page.width:.1f}pt;')
            out.write(f'height:{page.height:.1f}pt">\n')
            if len(page.rules) <= _MAX_RULES:
                out.writelines(_rules(page.rules))
            for area in page.pictures:
                data, media_type = cut_out(renderer, page, area)
                encoded = base64.b64encode(data).decode()
                out.write(f'<img alt="" src="data:{media_type};base64,{encoded}"{_place(area)}>\n')
            for block in page.reading_order():
                out.write(_line(block))
            out.write("</div>\n")
            pictures += len(page.pictures)
            lines += len(page.lines)
            if not page.lines:
                without_text.append(page.number)
        out.write("</body></html>\n")
    if not lines and not pictures:
        raise ToolError("conversion-failed", {"reason": "empty"})
    return {"pages": pages, "pictures": pictures, "pagesWithoutText": without_text}


def _place(item: Any) -> str:
    return (
        f' style="left:{item.x0:.1f}pt;top:{item.top:.1f}pt;'
        f'width:{item.x1 - item.x0:.1f}pt;height:{item.bottom - item.top:.1f}pt"'
    )


def _rules(rules: list[Any]) -> Iterator[str]:
    for item in rules:
        width, height = item.x1 - item.x0, item.bottom - item.top
        place = f"left:{item.x0:.1f}pt;top:{item.top:.1f}pt"
        if item.filled or min(width, height) < 1.5:
            size = f"width:{max(width, 0.75):.2f}pt;height:{max(height, 0.75):.2f}pt"
            yield f'<i style="{place};{size};background:{item.colour}"></i>\n'
        else:
            size = f"width:{width:.2f}pt;height:{height:.2f}pt"
            yield f'<i style="{place};{size};border:0.75pt solid {item.colour}"></i>\n'


def _line(line: Any) -> str:
    first = line.spans[0]
    parts = []
    for span in line.spans:
        text = escape(span.text)
        style = "font-weight:bold;" if span.bold else ""
        style += "font-style:italic;" if span.italic else ""
        if span is not first:
            style += f"font-size:{span.size:.1f}pt;" if span.size != first.size else ""
            style += f"color:{span.colour};" if span.colour != first.colour else ""
        family = f' class="{span.family}"' if span.family != first.family else ""
        parts.append(f'<span{family} style="{style}">{text}</span>' if style or family else text)
    place = f"left:{line.x0:.1f}pt;top:{line.top:.1f}pt;font-size:{first.size:.1f}pt"
    if first.colour != "#000000":
        place += f";color:{first.colour}"
    return f'<p class="{first.family}" style="{place}">{"".join(parts)}</p>\n'


TOOL = Tool(
    id="pdf-to-html",
    capabilities=(36,),
    accepts=(PDF,),
    output=Output("document.html", "text/html"),
    run=run,
    limits=ToolLimits(max_pages=50, timeout_seconds=180, cpu_seconds=120),
    accepts_password=True,
    network_isolation="preferred",
)
