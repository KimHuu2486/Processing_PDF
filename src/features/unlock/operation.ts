import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type UnlockMessages = typeof import("./messages.vi").default;
export const message = messagesOf<UnlockMessages>();

export interface UnlockInput {
  readonly file: InputFile;
  /**
   * The owner password always works. The password that opens the file is enough
   * if the file limits nothing else.
   */
  readonly password: string;
  readonly outputName: string;
}

export const unlockOperation = operationRef<UnlockInput>("unlock", () => {});
