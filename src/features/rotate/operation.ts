import type { PageRotation } from "../../pdf/types";
import { invalidInput, isPageRotation } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type RotateMessages = typeof import("./messages.vi").default;
export const message = messagesOf<RotateMessages>();

export interface RotateInput {
  readonly file: InputFile;
  /** Each page at most once. Pages that are not listed stay as they are. */
  readonly pages: ReadonlyArray<{
    /** Zero-based. */
    readonly pageIndex: number;
    /** Clockwise, added to the rotation the page already has. */
    readonly rotation: Exclude<PageRotation, 0>;
  }>;
  readonly outputName: string;
}

export const rotateOperation = operationRef<RotateInput>("rotate", ({ pages }) => {
  if (pages.length === 0) throw invalidInput(message("rotate.error.empty"));
  const isValid = pages.every(({ rotation }) => isPageRotation(rotation) && (rotation as PageRotation) !== 0);
  if (!isValid || new Set(pages.map(({ pageIndex }) => pageIndex)).size !== pages.length) throw invalidInput();
});
