/** Red, green and blue from 0 to 1. */
export type RgbColor = readonly [number, number, number];

export const isRgbColor = (color: RgbColor): boolean =>
  color.length === 3 && color.every((value) => value >= 0 && value <= 1);

/** From `#rrggbb`, as colour fields write it. */
export const rgbFromHex = (hex: string): RgbColor => {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
};
