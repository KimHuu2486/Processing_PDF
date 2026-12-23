import { parsePageRanges } from "../../ui/primitives/pageRange";
import type { SplitMethod } from "./operation";

/** Two halves: a result with one press, and an example of how ranges are typed. */
export function suggestedRanges(pageCount: number): string {
  const range = (start: number, end: number) => (start === end ? `${start}` : `${start}-${end}`);
  if (pageCount < 2) return "1";
  const half = Math.ceil(pageCount / 2);
  return `${range(1, half)}, ${range(half + 1, pageCount)}`;
}

export const suggestedSize = (pageCount: number) => Math.min(10, Math.max(1, Math.floor(pageCount / 2)));

export interface SplitSettings {
  kind: SplitMethod["kind"];
  ranges: string;
  size: number;
  parity: "both" | "odd" | "even";
}

/** Null while the typed ranges are not usable. */
export function toMethod({ kind, ranges, size, parity }: SplitSettings, pageCount: number): SplitMethod | null {
  switch (kind) {
    case "ranges": {
      const result = parsePageRanges(ranges, pageCount);
      return result.ok ? { kind, ranges: result.ranges } : null;
    }
    case "single":
      return { kind };
    case "every":
      return { kind, size };
    case "parity":
      return { kind, pages: parity };
  }
}

export function countFiles(method: SplitMethod, pageCount: number): number {
  switch (method.kind) {
    case "ranges":
      return method.ranges.length;
    case "single":
      return pageCount;
    case "every":
      return Math.ceil(pageCount / method.size);
    case "parity":
      return method.pages === "both" ? 2 : 1;
  }
}
