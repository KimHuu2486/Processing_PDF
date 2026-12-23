/** In points. */
export interface PaperSize {
  readonly width: number;
  readonly height: number;
}

/** Limits that viewers agree on for one side of a page. */
const MIN_SIDE = 3;
const MAX_SIDE = 14_400;

export function isPaperSize({ width, height }: PaperSize): boolean {
  return [width, height].every((side) => Number.isFinite(side) && side >= MIN_SIDE && side <= MAX_SIDE);
}
