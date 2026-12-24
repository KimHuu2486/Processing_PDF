import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type CompareMessages = typeof import("./messages.vi").default;
export const message = messagesOf<CompareMessages>();

export const DEFAULT_TOLERANCE = 24;
export const DEFAULT_COMPARE_DPI = 96;

export interface CompareInput {
  readonly before: InputFile;
  readonly after: InputFile;
  /** How far a colour channel, 0 to 255, may differ without counting. */
  readonly tolerance?: number;
  /** 36 to 300. */
  readonly dpi?: number;
}

export interface TextChange {
  readonly kind: "same" | "added" | "removed";
  readonly text: string;
}

/** Points from the top left corner of the displayed page. */
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PageComparison {
  /** `added` and `removed` pages exist in one file only. */
  readonly status: "same" | "changed" | "added" | "removed";
  /** The page's words in order; empty if no word changed. */
  readonly text: readonly TextChange[];
  /** Where the page looks different. */
  readonly regions: readonly Region[];
  /** Share of the page's pixels that differ, 0 to 1. */
  readonly changedShare: number;
  readonly sizeChanged?: true;
}

/**
 * The job's data. Page n is compared with page n. The job also returns one PNG
 * for each page that looks different, with the differences in red.
 */
export interface ComparisonReport {
  readonly beforePages: number;
  readonly afterPages: number;
  readonly pages: readonly PageComparison[];
}

export const compareOperation = operationRef<CompareInput>(
  "compare",
  ({ tolerance = DEFAULT_TOLERANCE, dpi = DEFAULT_COMPARE_DPI }) => {
    if (!(tolerance >= 0 && tolerance <= 255) || !(dpi >= 36 && dpi <= 300)) throw invalidInput();
  },
);
