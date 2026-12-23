export const NUMBER_STYLES = ["decimal", "roman-lower", "roman-upper", "letters-lower", "letters-upper"] as const;
export type NumberStyle = (typeof NUMBER_STYLES)[number];

/** Roman numerals have no zero and no agreed form from 4000. */
export const MAX_STYLED_NUMBER = 3999;

const ROMAN: readonly [number, string][] = [
  [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
  [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
];

function roman(value: number): string {
  let rest = value;
  let text = "";
  for (const [size, letters] of ROMAN) {
    while (rest >= size) {
      text += letters;
      rest -= size;
    }
  }
  return text;
}

/** a to z, then aa, ab and so on, as spreadsheet columns are named. */
function letters(value: number): string {
  let text = "";
  for (let rest = value; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    text = String.fromCharCode(97 + ((rest - 1) % 26)) + text;
  }
  return text;
}

export function formatNumber(value: number, style: NumberStyle): string {
  switch (style) {
    case "decimal":
      return String(value);
    case "roman-lower":
      return roman(value);
    case "roman-upper":
      return roman(value).toUpperCase();
    case "letters-lower":
      return letters(value);
    case "letters-upper":
      return letters(value).toUpperCase();
  }
}
