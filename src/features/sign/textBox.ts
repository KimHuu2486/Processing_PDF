import { type Box, fitBox, type Size } from "../shared/editor/boxMath";
import { TEXT_LINE } from "./operation";

type Measure = (line: string, size: number) => number;

const linesOf = (text: string) => text.split(/\r?\n/);

/** Text size in points, which follows from the height of the box. */
export const fontSizeOf = (text: string, { height }: Size): number => height / (linesOf(text).length * TEXT_LINE.height);

/** The box of a text, with the same top left corner. An empty text is as wide as `placeholder`. */
export function textBox(text: string, size: number, at: { x: number; y: number }, page: Size, measure: Measure, placeholder: string): Box {
  const lines = linesOf(text.trim() ? text : placeholder);
  return fitBox(
    {
      x: at.x,
      y: at.y,
      width: Math.max(...lines.map((line) => measure(line, size))),
      height: linesOf(text).length * TEXT_LINE.height * size,
    },
    page,
  );
}
