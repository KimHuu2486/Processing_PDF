import type { PDFPageProxy } from "pdfjs-dist";

/** A run of text in the frame of its own reading direction, in points. */
interface Run {
  readonly text: string;
  /** Along the baseline, and of the baseline from the top. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly size: number;
  readonly rightToLeft: boolean;
}

export interface TextLine {
  readonly text: string;
  /** True if more space than usual separates it from the line before. */
  readonly startsBlock: boolean;
}

type Matrix = readonly number[];

const multiply = (m: Matrix, n: Matrix) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Share of the text size by which baselines of one line may differ. */
const BASELINE_TOLERANCE = 0.4;
/** Gaps wider than this share of the text size separate words. */
const WORD_GAP = 0.15;
/** Baselines further apart than this many text sizes start a new block. */
const BLOCK_GAP = 1.9;

function joinRuns(runs: readonly Run[]): string {
  const rightToLeft = runs.filter((run) => run.rightToLeft).length > runs.length / 2;
  const ordered = [...runs].sort((a, b) => (rightToLeft ? b.x - a.x : a.x - b.x));
  let text = "";
  let previous: Run | undefined;
  for (const run of ordered) {
    if (previous) {
      const gap = rightToLeft
        ? previous.x - (run.x + run.width)
        : run.x - (previous.x + previous.width);
      if (gap > WORD_GAP * Math.max(run.size, previous.size)) text += " ";
    }
    text += run.text;
    previous = run;
  }
  return text.replace(/\s+/g, " ").trim().normalize("NFC");
}

function toLines(runs: readonly Run[]): TextLine[] {
  const rows: { y: number; size: number; runs: Run[] }[] = [];
  for (const run of [...runs].sort((a, b) => a.y - b.y)) {
    // Text of one row can alternate between two baselines, such as an exponent's.
    const row = rows
      .slice(-3)
      .find(({ y, size }) => Math.abs(run.y - y) <= BASELINE_TOLERANCE * Math.max(size, run.size));
    if (!row) rows.push({ y: run.y, size: run.size, runs: [run] });
    else {
      row.runs.push(run);
      if (run.size > row.size) Object.assign(row, { y: run.y, size: run.size });
    }
  }
  rows.sort((a, b) => a.y - b.y);
  return rows.map(({ y, size, runs }, index) => {
    const above = rows[index - 1];
    return {
      text: joinRuns(runs),
      startsBlock: above !== undefined && y - above.y > BLOCK_GAP * Math.max(size, above.size),
    };
  });
}

/**
 * Text as a reader sees the turned and cropped page: lines from top to bottom
 * by baseline. Columns side by side therefore share lines. Text in another
 * direction follows as blocks of its own.
 */
export async function readTextLines(page: PDFPageProxy): Promise<TextLine[]> {
  const viewport = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent({ includeMarkedContent: false });
  const byDirection = new Map<number, Run[]>();
  for (const item of items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [a, b, c, d, x, y] = multiply(viewport.transform, item.transform as number[]);
    if (x < -1 || y < -1 || x > viewport.width + 1 || y > viewport.height + 1) continue;
    const angle = Math.atan2(b, a);
    const degrees = (Math.round((angle * 180) / Math.PI) + 360) % 360;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const run: Run = {
      text: item.str,
      x: x * cos + y * sin,
      y: y * cos - x * sin,
      width: item.width,
      size: Math.hypot(c, d) || Math.hypot(a, b),
      rightToLeft: item.dir === "rtl",
    };
    const runs = byDirection.get(degrees);
    if (runs) runs.push(run);
    else byDirection.set(degrees, [run]);
  }
  return [...byDirection]
    .sort(([a], [b]) => a - b)
    .flatMap(([, runs], group) =>
      toLines(runs).map((line, index) => (group > 0 && index === 0 ? { ...line, startsBlock: true } : line)));
}
