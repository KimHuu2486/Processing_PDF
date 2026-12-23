import type { Message } from "./messages";

export interface InputFile {
  readonly id: string;
  readonly name: string;
  /** Cloned to the worker by reference, without copying its bytes. */
  readonly blob: Blob;
}

export interface OutputFile {
  readonly name: string;
  readonly mimeType: string;
  readonly blob: Blob;
}

export interface JobOutput {
  readonly files: readonly OutputFile[];
  /** What the user should know about the result, such as dropped content. */
  readonly warnings?: readonly Message[];
}

export interface Progress {
  readonly phase: "queued" | "uploading" | "loading" | "processing" | "saving";
  /** Completed share of this phase from 0 to 1, or null when unknown. */
  readonly fraction: number | null;
  readonly message?: Message;
}

export interface OperationContext {
  readonly signal: AbortSignal;
  /** May be called as often as convenient; the platform throttles it. */
  progress(progress: Progress): void;
}

const PROCESSING_SHARE = 90;
const SAVING_PERCENT = 95;

/** Overall percentage for a progress bar; undefined means indeterminate. */
export function toPercent({ phase, fraction }: Progress): number | undefined {
  if (phase === "saving") return SAVING_PERCENT;
  if (fraction === null) return undefined;
  return Math.min(1, Math.max(0, fraction)) * PROCESSING_SHARE;
}
