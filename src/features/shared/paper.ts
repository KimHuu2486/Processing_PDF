import type { PaperSize } from "../../pdf/paperSize";
import { numberIn, oneOf, shape } from "./readSettings";
import { mmToPoints } from "./units";

/** In millimetres, upright. */
const PAPERS = {
  a4: { name: "A4", width: 210, height: 297 },
  letter: { name: "Letter", width: 215.9, height: 279.4 },
  a3: { name: "A3", width: 297, height: 420 },
  a5: { name: "A5", width: 148, height: 210 },
  legal: { name: "Legal", width: 215.9, height: 355.6 },
} as const;

export type PaperId = keyof typeof PAPERS;
export const PAPER_IDS = Object.keys(PAPERS) as PaperId[];

/** In millimetres. Smaller or larger paper is not usable in common viewers. */
export const MIN_SIDE = 10;
export const MAX_SIDE = 5000;

export interface Paper {
  readonly id: PaperId | "custom";
  /** In millimetres. Only used by a custom paper. */
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_PAPER: Paper = { id: "a4", width: 210, height: 297 };

/** `A4 (210 × 297 mm)` */
export function describePaper(id: PaperId, locale: string): string {
  const { name, width, height } = PAPERS[id];
  const format = (value: number) => new Intl.NumberFormat(locale).format(Math.round(value));
  return `${name} (${format(width)} × ${format(height)} mm)`;
}

/** A short name of any paper, for a summary. */
export function describePaperChoice({ id, width, height }: Paper, locale: string): string {
  if (id !== "custom") return PAPERS[id].name;
  const format = (value: number) => new Intl.NumberFormat(locale).format(value);
  return `${format(width)} × ${format(height)} mm`;
}

export const isPaper = shape<Paper>({
  id: oneOf([...PAPER_IDS, "custom"]),
  width: numberIn(MIN_SIDE, MAX_SIDE),
  height: numberIn(MIN_SIDE, MAX_SIDE),
});

export function paperInPoints(paper: Paper): PaperSize {
  const { width, height } = paper.id === "custom" ? paper : PAPERS[paper.id];
  return { width: mmToPoints(width), height: mmToPoints(height) };
}
