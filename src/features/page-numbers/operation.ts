import type { PageNumberPosition, PageRange } from "../../pdf/types";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { type Locale, LOCALES, messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";
import { MAX_STYLED_NUMBER, NUMBER_STYLES, type NumberStyle } from "./numberStyles";

export type PageNumbersMessages = typeof import("./messages.vi").default;
export const message = messagesOf<PageNumbersMessages>();

export interface PageNumbersInput {
  readonly file: InputFile;
  readonly range: PageRange;
  readonly startNumber: number;
  readonly position: PageNumberPosition;
  /** In points. */
  readonly fontSize: number;
  /** Distance from the page edge in points. */
  readonly margin: number;
  readonly outputName: string;
}

export const POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const satisfies readonly PageNumberPosition[];

const within = (value: number, minimum: number, maximum: number) => value >= minimum && value <= maximum;

export const pageNumbersOperation = operationRef<PageNumbersInput>(
  "page-numbers",
  ({ startNumber, position, fontSize, margin }) => {
    if (
      !Number.isInteger(startNumber) ||
      !POSITIONS.includes(position) ||
      !within(fontSize, 8, 48) ||
      !within(margin, 0, 72)
    ) {
      throw invalidInput(message("page-numbers.error.settings"));
    }
  },
);

export interface NumberPagesInput {
  readonly file: InputFile;
  readonly range: PageRange;
  /**
   * Text around the number, such as `Trang {page} / {total}` or `A-{page}`.
   * `{total}` is the last number of the range.
   */
  readonly template: string;
  readonly style: NumberStyle;
  readonly startNumber: number;
  readonly position: PageNumberPosition;
  /** Swaps left and right on even pages of the file, for two-sided printing. */
  readonly facingPages: boolean;
  /** In points. */
  readonly fontSize: number;
  /** Distance from the page edge in points. */
  readonly margin: number;
  readonly outputName: string;
}

const isTextLayout = ({ startNumber, fontSize, margin }: { startNumber: number; fontSize: number; margin: number }) =>
  Number.isInteger(startNumber) && within(fontSize, 4, 72) && within(margin, 0, 144);

export const numberPagesOperation = operationRef<NumberPagesInput>("number-pages", (input) => {
  const { template, style, startNumber, position, range } = input;
  if (!isTextLayout(input) || !POSITIONS.includes(position) || !NUMBER_STYLES.includes(style)) {
    throw invalidInput(message("page-numbers.error.settings"));
  }
  if (!template.includes("{page}")) {
    throw invalidInput(message("page-numbers.error.no-page-token", { token: "{page}" }));
  }
  const last = startNumber + range.end - range.start;
  if (style !== "decimal" && (startNumber < 1 || last > MAX_STYLED_NUMBER)) {
    throw invalidInput(message("page-numbers.error.style-range"));
  }
});

export interface EdgeTexts {
  readonly left?: string;
  readonly center?: string;
  readonly right?: string;
}

export interface HeaderFooterInput {
  readonly file: InputFile;
  readonly range: PageRange;
  /** Texts may contain `{page}`, `{total}` (pages in the file) and `{date}`. */
  readonly header: EdgeTexts;
  readonly footer: EdgeTexts;
  /** Year, month and day, such as `2026-03-05`. */
  readonly date: string;
  /** Decides how the date is written. */
  readonly locale: Locale;
  /** `{page}` on the first page of the range. */
  readonly startNumber: number;
  readonly facingPages: boolean;
  readonly fontSize: number;
  readonly margin: number;
  readonly outputName: string;
}

function isDate(value: string): boolean {
  const time = Date.parse(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export const headerFooterOperation = operationRef<HeaderFooterInput>("header-footer", (input) => {
  const texts = [input.header, input.footer].flatMap(({ left, center, right }) => [left, center, right]);
  if (!texts.some((text) => text?.trim())) throw invalidInput(message("page-numbers.error.empty"));
  if (!isTextLayout(input) || !isDate(input.date) || !LOCALES.includes(input.locale)) {
    throw invalidInput(message("page-numbers.error.settings"));
  }
});
