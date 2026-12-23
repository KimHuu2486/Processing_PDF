import type { Box, Point, Size } from "../shared/editor/boxMath";
import { PAGE_TEXT_FAMILY } from "../shared/editor/pageText";
import { TEXT_LINE } from "../shared/editor/textLayout";
import { arrowOf } from "./arrow";
import { endsOf, type LineObject, type Placed } from "./objects";

const pointsOf = (points: readonly Point[]) => points.map(({ x, y }) => `${x},${y}`).join(" ");

/** A line in the units of the page. */
export function LineDrawing({ from, to, line }: {
  from: Point; to: Point; line: Pick<LineObject, "kind" | "color" | "thickness" | "opacity">;
}) {
  const { shaftEnd, head } = arrowOf(from, to, line.thickness);
  const end = line.kind === "arrow" ? shaftEnd : to;
  return (
    <>
      <line
        x1={from.x} y1={from.y} x2={end.x} y2={end.y} stroke={line.color} strokeWidth={line.thickness} strokeOpacity={line.opacity}
        strokeLinecap={line.kind === "arrow" ? "butt" : "round"}
      />
      {line.kind === "arrow" && <polygon points={pointsOf(head)} fill={line.color} fillOpacity={line.opacity} />}
    </>
  );
}

const Drawing = ({ box, children }: { box: Box; children: React.ReactNode }) => (
  <svg
    viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
    preserveAspectRatio="none"
    aria-hidden
    className="pointer-events-none absolute inset-0 size-full overflow-visible"
  >
    {children}
  </svg>
);

/** What an object looks like in the file, inside its box. */
export function ObjectView({ object, page, placeholder }: { object: Placed; page: Size; placeholder: string }) {
  const { box } = object;
  switch (object.kind) {
    case "text":
      return (
        <div
          className="pointer-events-none overflow-visible whitespace-pre"
          style={{
            fontFamily: `"${PAGE_TEXT_FAMILY}", sans-serif`,
            fontSize: `${(object.size / page.width) * 100}cqw`,
            lineHeight: TEXT_LINE.height,
            textAlign: object.align,
            color: object.text.trim() ? object.color : "#6b6b6b",
          }}
        >
          {object.text.trim()
            ? object.lines.map((line, index) => (
                // Lines have no identity of their own.
                <div key={index} style={{ height: `${TEXT_LINE.height}em` }}>{line}</div>
              ))
            : placeholder}
        </div>
      );
    case "image":
      return <img src={object.picture.previewUrl} alt="" draggable={false} className="pointer-events-none size-full" />;
    case "cover":
      return <div className="size-full" style={{ backgroundColor: object.color }} />;
    case "link":
      return <div className="size-full border border-dashed border-(--select) bg-(--select)/10" />;
    case "line":
    case "arrow": {
      const [from, to] = endsOf(object);
      return <Drawing box={box}><LineDrawing from={from} to={to} line={object} /></Drawing>;
    }
    default: {
      const width = object.line ? Math.min(object.thickness, box.width, box.height) : 0;
      const paint = {
        fill: object.fill ?? "none", fillOpacity: object.opacity,
        stroke: object.line ?? "none", strokeOpacity: object.opacity, strokeWidth: width,
      };
      return (
        <Drawing box={box}>
          {object.kind === "rectangle" ? (
            <rect x={box.x + width / 2} y={box.y + width / 2} width={box.width - width} height={box.height - width} {...paint} />
          ) : (
            <ellipse
              cx={box.x + box.width / 2} cy={box.y + box.height / 2} rx={(box.width - width) / 2} ry={(box.height - width) / 2} {...paint}
            />
          )}
        </Drawing>
      );
    }
  }
}
