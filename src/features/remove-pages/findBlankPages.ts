import { type PageSelection, validatePageSelection } from "../../pdf/pageSelection";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { operationRef } from "../../platform/operation";

/** About ten pixels of an A4 page at 72 dpi: less than one small digit. */
export const DEFAULT_BLANK_THRESHOLD = 0.00002;

export interface FindBlankPagesInput {
  readonly file: InputFile;
  readonly pages?: PageSelection;
  /** Largest share of a page, 0 to 1, that ink may cover on a blank page. */
  readonly threshold?: number;
}

/** The job's data. Suggestions only: nothing is deleted. */
export interface BlankPageReport {
  /** Zero-based pages at or below the threshold. */
  readonly blank: readonly number[];
  /**
   * Ink share of each examined page, to apply another threshold without a new
   * job. A page with a dark background counts as covered in ink.
   */
  readonly ink: readonly number[];
}

export const findBlankPagesOperation = operationRef<FindBlankPagesInput>(
  "find-blank-pages",
  ({ pages, threshold = DEFAULT_BLANK_THRESHOLD }) => {
    validatePageSelection(pages);
    if (!(threshold >= 0 && threshold <= 1)) throw invalidInput();
  },
);
