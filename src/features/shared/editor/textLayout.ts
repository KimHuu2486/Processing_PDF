/**
 * Height of a line of text, and of its baseline below the top, as shares of the text size.
 * Browsers put the baseline of the page text font at the same height, so the preview matches.
 */
export const TEXT_LINE = { height: 1.35, baseline: 1.0425 } as const;

type Measure = (line: string, size: number) => number;

/** Breaks lines between words where they are wider than `width`, and inside words that are wider themselves. */
export function wrapText(text: string, size: number, width: number, measure: Measure): string[] {
  // Room for rounding, or the widest line of a box that was made to fit would break.
  const fits = (line: string) => measure(line, size) <= width + 0.01;
  return text.normalize("NFC").replaceAll("\t", "    ").split(/\r?\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const part of paragraph.match(/\s+|\S+/g) ?? []) {
      if (fits(line + part.trimEnd())) {
        line += part;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = "";
      if (!part.trim()) continue;
      for (const character of part.match(/\P{M}\p{M}*/gu) ?? []) {
        if (line && !fits(line + character)) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    return [...lines, line.trimEnd()];
  });
}
