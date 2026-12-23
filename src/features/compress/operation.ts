import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export const message = messagesOf<typeof import("./messages.vi").default>();

/** Images above `dpi` are reduced to it. Lossless leaves images alone. */
export const COMPRESSION_LEVELS = {
  lossless: null,
  light: { dpi: 220, quality: 0.85 },
  balanced: { dpi: 150, quality: 0.72 },
  strong: { dpi: 96, quality: 0.5 },
} as const;

export interface CompressInput {
  readonly file: InputFile;
  readonly level: keyof typeof COMPRESSION_LEVELS;
  readonly outputName: string;
}

export const compressOperation = operationRef<CompressInput>("compress", ({ level }) => {
  if (!Object.hasOwn(COMPRESSION_LEVELS, level)) throw invalidInput();
});
