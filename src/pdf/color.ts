/** Red, green and blue from 0 to 1. */
export type RgbColor = readonly [number, number, number];

export const isRgbColor = (color: RgbColor): boolean =>
  color.length === 3 && color.every((value) => value >= 0 && value <= 1);
