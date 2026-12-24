import type { Size } from "../shared/editor/boxMath";
import { lineOfQuad, NOTE_INK, NOTE_LINES, NOTE_OUTLINE, smoothStroke } from "./markGeometry";
import type { AnnotationShape } from "./operation";

const cssColor = (color: readonly number[]) => `rgb(${color.map((value) => value * 255).join(" ")})`;

function Shape({ shape }: { shape: AnnotationShape }) {
  const color = cssColor(shape.color);
  switch (shape.kind) {
    case "highlight":
      return (
        <path
          d={shape.quads.map(([a, b, c, d]) => `M${a.x} ${a.y}L${b.x} ${b.y}L${d.x} ${d.y}L${c.x} ${c.y}Z`).join("")}
          fill={color}
          fillOpacity={shape.opacity}
        />
      );
    case "underline":
    case "strikeout": {
      const { kind, opacity } = shape;
      return shape.quads.map((quad, index) => {
        const { from, to, thickness } = lineOfQuad(quad, kind);
        return <line key={index} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={color} strokeWidth={thickness} strokeOpacity={opacity} />;
      });
    }
    case "ink":
      return shape.strokes.map((points, index) => {
        const { start, curves, end } = smoothStroke(points);
        const path = curves.map(({ control, to }) => `Q${control.x} ${control.y} ${to.x} ${to.y}`).join("");
        return (
          <path
            key={index} d={`M${start.x} ${start.y}${path}L${end.x} ${end.y}`} fill="none"
            stroke={color} strokeWidth={shape.thickness} strokeOpacity={shape.opacity} strokeLinecap="round" strokeLinejoin="round"
          />
        );
      });
    case "note":
      return (
        <g transform={`translate(${shape.at.x} ${shape.at.y})`} stroke={NOTE_INK} strokeLinejoin="round">
          <path d={`M${NOTE_OUTLINE.map(({ x, y }) => `${x} ${y}`).join("L")}Z`} fill={color} />
          {NOTE_LINES.map(([from, to]) => <line key={from.y} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />)}
        </g>
      );
  }
}

/** An annotation as the file draws it, over the whole page. */
export function MarkView({ shape, page }: { shape: AnnotationShape; page: Size }) {
  return (
    <svg
      viewBox={`0 0 ${page.width} ${page.height}`}
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full"
      // Like ink of a marker: text under it stays as dark as it was.
      style={shape.kind === "highlight" ? { mixBlendMode: "multiply" } : undefined}
    >
      <Shape shape={shape} />
    </svg>
  );
}
