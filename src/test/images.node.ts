import { createCanvas } from "@napi-rs/canvas";

import type { InputFile } from "../platform/job";

/** Left half red, right half blue. */
export function twoColorImage(width: number, height: number, type: "png" | "jpeg" = "png"): InputFile {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ff0000";
  context.fillRect(0, 0, width / 2, height);
  context.fillStyle = "#0000ff";
  context.fillRect(width / 2, 0, width / 2, height);
  const bytes = type === "png" ? canvas.toBuffer("image/png") : canvas.toBuffer("image/jpeg", 95);
  return { id: "image", name: `logo.${type}`, blob: new Blob([new Uint8Array(bytes)]) };
}

type Rgb = [number, number, number];
export const isRed = ([r, g, b]: Rgb) => r > 200 && g < 80 && b < 80;
export const isBlue = ([r, g, b]: Rgb) => b > 200 && r < 80 && g < 80;
export const isDark = ([r, g, b]: Rgb) => r + g + b < 300;
export const isInk = ([r, g, b]: Rgb) => r + g + b < 700;
