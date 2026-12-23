import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Vitest replaces CSS imports with an empty module, so read the files directly.
const fonts = readFileSync("src/ui/fonts/fonts.css", "utf8");
const tokens = readFileSync("src/ui/tokens.css", "utf8");

type Palette = Record<string, string>;

function palette(selector: string): Palette {
  const start = tokens.indexOf(`${selector} {`);
  const block = tokens.slice(start, tokens.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((match) => [match[1], match[2]]),
  );
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

const pairs: [foreground: string, backgrounds: string[], minimum: number][] = [
  ["text", ["bg", "surface", "sunken", "select-subtle", "danger-subtle", "success-subtle", "warning-subtle"], 4.5],
  ["text-2", ["bg", "surface", "sunken"], 4.5],
  ["text-3", ["bg", "surface", "sunken"], 4.5],
  ["on-brand", ["brand", "brand-hover", "brand-active"], 4.5],
  ["brand-text", ["bg", "surface"], 4.5],
  ["on-select", ["select"], 4.5],
  ["select", ["surface"], 4.5],
  ["select", ["select-subtle"], 3],
  ["danger", ["surface", "danger-subtle"], 4.5],
  ["success", ["surface", "success-subtle"], 4.5],
  ["warning", ["surface", "warning-subtle"], 4.5],
  ["control", ["surface", "bg"], 3],
  ["focus", ["bg", "surface", "sunken"], 3],
  ["brand", ["bg", "surface"], 3],
];

describe.each([
  ["light", palette(":root")],
  ["dark", palette(':root[data-theme="dark"]')],
])("%s tokens", (_theme, colors) => {
  it.each(pairs.flatMap(([fg, bgs, min]) => bgs.map((bg) => [fg, bg, min] as const)))(
    "%s on %s reaches %s:1",
    (fg, bg, min) => {
      expect(contrast(colors[fg]!, colors[bg]!)).toBeGreaterThanOrEqual(min);
    },
  );

  it("defines every colour that Tailwind exposes", () => {
    const used = [...tokens.matchAll(/--color-[\w-]+: var\(--([\w-]+)\)/g)].map((match) => match[1]!);
    expect(used).toHaveLength(23);
    expect(used.filter((name) => !colors[name])).toEqual([]);
  });
});

describe("fonts", () => {
  it("loads only the latin and vietnamese subsets in the normal style", () => {
    const files = [...fonts.matchAll(/files\/([\w-]+)\.woff2/g)].map((match) => match[1]);
    expect(files).toEqual(["ibm-plex-sans-vietnamese-wght-normal", "ibm-plex-sans-latin-wght-normal"]);
  });
});
