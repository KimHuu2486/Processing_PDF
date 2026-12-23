import type { PageNumberPosition, PageRange } from "../../pdf/types";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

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
