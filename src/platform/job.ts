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
  /** Heading of the result, when it depends on what happened. */
  readonly title?: Message;
  /** Facts about the result that are no reason for concern. */
  readonly notes?: readonly Message[];
  /** What the user should know about the result, such as dropped content. */
  readonly warnings?: readonly Message[];
}

export interface Progress {
  readonly phase: "waking" | "queued" | "uploading" | "loading" | "processing" | "saving";
  /** Completed share of this phase from 0 to 1, or null when unknown. */
  readonly fraction: number | null;
  readonly message?: Message;
  /** While waking: when the wait for the server began, as from Date.now(). */
  readonly startedAt?: number;
}

export interface OperationContext {
  readonly signal: AbortSignal;
  /** May be called as often as convenient; the platform throttles it. */
  progress(progress: Progress): void;
  /** The job is one of many, so it waits when the server takes no more jobs for now. */
  readonly isPatient?: boolean;
}

const PROCESSING_SHARE = 90;
const SAVING_PERCENT = 95;

/** Overall percentage for a progress bar; undefined means indeterminate. */
export function toPercent({ phase, fraction }: Progress): number | undefined {
  if (phase === "saving") return SAVING_PERCENT;
  if (fraction === null) return undefined;
  const share = Math.min(1, Math.max(0, fraction));
  // An upload is a step of its own, with its own bar.
  return share * (phase === "uploading" ? 100 : PROCESSING_SHARE);
}
