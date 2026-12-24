import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type CompressMessages = typeof import("./messages.vi").default;
export const message = messagesOf<CompressMessages>();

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
  /** Uploads the file to compress it on the server. */
  readonly useServer?: boolean;
  /** Orders the file for viewing on the web instead of compressing it. Only the server can do this. */
  readonly forWeb?: boolean;
}

export const compressOperation = operationRef<CompressInput>("compress", ({ level }) => {
  if (!Object.hasOwn(COMPRESSION_LEVELS, level)) throw invalidInput();
});
