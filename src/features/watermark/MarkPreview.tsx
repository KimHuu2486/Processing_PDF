import { useId } from "react";

import { PAGE_FONT, type MeasureText } from "../shared/usePageFont";
import type { PageSize } from "../shared/usePageSize";
import type { MarkImage } from "./markImage";
import { fitImage, layOutMarks, layOutText } from "./markLayout";
import type { WatermarkPlacement } from "./operation";

/** Turns the upward y axis of documents into the downward one of the screen. */
const flip = (height: number) => `translate(0 ${height}) scale(1 -1)`;

export type PreviewMark =
  | { kind: "text"; text: string; fontSize: number; color: string }
  | { kind: "image"; image: MarkImage; width: number };

export interface MarkPreviewProps {
  page: PageSize;
  mark: PreviewMark;
  placement: WatermarkPlacement;
  rotation: number;
  opacity: number;
  widthOf: MeasureText;
}

export function MarkPreview({ page, mark, placement, rotation, opacity, widthOf }: MarkPreviewProps) {
  const id = useId();
  const text = mark.kind === "text" ? layOutText(mark.text, mark.fontSize, widthOf) : null;
  const imageWidth = mark.kind === "image" ? page.width * mark.width : 0;
  const size =
    mark.kind === "image"
      ? { width: imageWidth, height: (imageWidth * mark.image.height) / mark.image.width }
      : text!;
  return (
    <>
      <defs>
        <g id={id}>
          {mark.kind === "image" ? (
            <image href={mark.image.previewUrl} {...size} preserveAspectRatio="none" transform={flip(size.height)} />
          ) : (
            text!.lines.map((line, index) => (
              <text
                key={index}
                transform={`translate(${line.x} ${line.y}) scale(1 -1)`}
                fontSize={mark.fontSize}
                fontFamily={`"${PAGE_FONT}", sans-serif`}
                fill={mark.color}
              >
                {line.text}
              </text>
            ))
          )}
        </g>
      </defs>
      <g transform={flip(page.height)}>
        {layOutMarks(page, size, { placement, rotation }).map((matrix, index) => (
          <use key={index} href={`#${id}`} opacity={opacity} transform={`matrix(${matrix.join(" ")})`} />
        ))}
      </g>
    </>
  );
}

export type PreviewBackground =
  | { kind: "color"; color: string }
  | { kind: "image"; image: MarkImage; fit: "cover" | "contain" | "stretch" };

export function BackgroundPreview({
  page,
  background,
  opacity,
}: {
  page: PageSize;
  background: PreviewBackground;
  opacity: number;
}) {
  if (background.kind === "color") return <rect {...page} fill={background.color} opacity={opacity} />;
  return (
    <image
      href={background.image.previewUrl}
      {...fitImage(page, background.image, background.fit)}
      preserveAspectRatio="none"
      opacity={opacity}
    />
  );
}
