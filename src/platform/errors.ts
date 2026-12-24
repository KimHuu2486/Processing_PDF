import { coreMessage, type Message } from "./messages";
import type { ServerProblem } from "./serverErrors";

export type CoreErrorCode =
  | "cancelled"
  | "corrupt-pdf"
  | "encrypted-pdf"
  | "empty-pdf"
  | "invalid-input"
  | "unsupported-file"
  | "too-large"
  | "out-of-memory"
  | "local-only"
  | "server-unavailable"
  | "server-busy"
  | "timeout"
  | "internal";

export interface JobErrorInfo {
  readonly code: CoreErrorCode;
  /** Localized when rendered, never where the error is raised. */
  readonly message: Message;
  /** Name of the input that failed. */
  readonly file?: string;
  readonly retryable: boolean;
  /** Set when a server job failed, for screens that offer a way out of one problem. */
  readonly server?: ServerProblem;
  /** English detail for the console. Never shown to users. */
  readonly diagnostic?: string;
}

const RETRYABLE: ReadonlySet<CoreErrorCode> = new Set([
  "server-unavailable",
  "server-busy",
  "timeout",
  "internal",
]);

export class JobError extends Error {
  readonly info: JobErrorInfo;

  constructor(
    code: CoreErrorCode,
    { message = coreMessage(`core.error.${code}`), ...details }: Partial<Omit<JobErrorInfo, "code">> = {},
  ) {
    super(details.diagnostic ?? message.key);
    this.name = "JobError";
    this.info = { code, message, retryable: RETRYABLE.has(code), ...details };
  }

  get code(): CoreErrorCode {
    return this.info.code;
  }
}

/** Rebuilds an error that crossed a worker boundary as plain data. */
export function fromJobErrorInfo({ code, ...details }: JobErrorInfo): JobError {
  return new JobError(code, details);
}

/** DOMException does not extend Error in every environment. */
export function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function toJobError(error: unknown): JobError {
  if (error instanceof JobError) return error;
  // Safari evaluates a worker's entry again when a chunk imports it, which makes a second class.
  if (error instanceof Error && error.name === "JobError" && "info" in error) return error as JobError;
  if (isAbortError(error)) return new JobError("cancelled");
  const diagnostic = describeError(error);
  if (error instanceof RangeError && /allocation|memory|array length|array buffer/i.test(diagnostic)) {
    return new JobError("out-of-memory", { diagnostic });
  }
  return new JobError("internal", { diagnostic });
}

export function toJobErrorInfo(error: unknown): JobErrorInfo {
  return toJobError(error).info;
}
