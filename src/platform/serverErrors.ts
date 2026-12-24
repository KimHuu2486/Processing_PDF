import { JobError, type CoreErrorCode } from "./errors";
import { coreMessage, type CoreCatalog, type Message, type MessageParams } from "./messages";

/** What can go wrong with a server job: the codes of docs/API.md, then those found by the client. */
const PROBLEMS = {
  "invalid-options": "invalid-input",
  "invalid-page-range": "invalid-input",
  "invalid-request": "internal",
  "invalid-token": "internal",
  "job-not-found": "server-unavailable",
  "tool-not-found": "server-unavailable",
  "not-found": "server-unavailable",
  "method-not-allowed": "internal",
  "upload-timeout": "timeout",
  "not-ready": "server-busy",
  // The server gave the job up. A cancel by the user never gets this far.
  "cancelled": "timeout",
  "file-too-large": "too-large",
  "too-many-pages": "too-large",
  "archive-too-large": "too-large",
  "unsupported-type": "unsupported-file",
  "type-mismatch": "unsupported-file",
  "corrupt-file": "corrupt-pdf",
  "encrypted-pdf": "encrypted-pdf",
  "wrong-password": "encrypted-pdf",
  "active-content-blocked": "unsupported-file",
  "no-tables-found": "invalid-input",
  "no-text-found": "invalid-input",
  "validation-failed": "internal",
  "conversion-failed": "internal",
  "rate-limited": "server-busy",
  "queue-full": "server-busy",
  "daily-limit": "server-busy",
  "internal-error": "internal",
  "server-restarting": "server-busy",
  "memory-limit": "too-large",
  "tool-unavailable": "server-unavailable",
  "job-timeout": "timeout",

  "offline": "server-unavailable",
  "unreachable": "server-unavailable",
  "upload-interrupted": "server-unavailable",
  "connection-lost": "server-unavailable",
  "download-interrupted": "server-unavailable",
} as const satisfies Record<string, CoreErrorCode>;

export type ServerProblem = keyof typeof PROBLEMS;
export const SERVER_PROBLEMS = Object.keys(PROBLEMS) as readonly ServerProblem[];

/** Doing the same again can work. For the rest the user has to change something first. */
const RETRYABLE: ReadonlySet<ServerProblem> = new Set<ServerProblem>([
  "job-not-found",
  "upload-timeout",
  "not-ready",
  "cancelled",
  "rate-limited",
  "queue-full",
  "internal-error",
  "server-restarting",
  "offline",
  "unreachable",
  "upload-interrupted",
  "connection-lost",
  "download-interrupted",
]);

export type ProblemDetails = Readonly<Record<string, unknown>>;

/** Lets a tool say more about a problem than the general text. */
export type ExplainProblem = (problem: ServerProblem, details: ProblemDetails) => Message | undefined;

export interface ProblemOptions {
  readonly details?: ProblemDetails;
  /** Seconds, from Retry-After. */
  readonly retryAfter?: number;
  readonly diagnostic?: string;
}

const MIB = 1024 * 1024;

function describe(problem: ServerProblem, details: ProblemDetails, retryAfter?: number): Message {
  const message = (key: keyof CoreCatalog, params: MessageParams) => coreMessage(key, params);
  const { pages, maxPages, maxBytes } = details;
  if (problem === "too-many-pages" && typeof pages === "number" && typeof maxPages === "number") {
    return message("core.server.too-many-pages-of", { pages, max: maxPages });
  }
  if (problem === "file-too-large" && typeof maxBytes === "number") {
    return message("core.server.file-too-large-of", { max: Math.floor(maxBytes / MIB) });
  }
  if (problem === "rate-limited" && retryAfter !== undefined) {
    return message("core.server.rate-limited-for", { minutes: Math.max(1, Math.ceil(retryAfter / 60)) });
  }
  if (problem === "daily-limit") {
    // A job that ends with it has no Retry-After, so the details carry the time as well.
    const seconds = retryAfter ?? details.retryAfter;
    if (typeof seconds === "number") {
      return message("core.server.daily-limit-for", { hours: Math.max(1, Math.ceil(seconds / 3600)) });
    }
  }
  return coreMessage(`core.server.${problem}`);
}

/** The error a user sees for a problem with the server. */
export function serverError(
  problem: ServerProblem,
  { details = {}, retryAfter, diagnostic = problem }: ProblemOptions = {},
  explain?: ExplainProblem,
): JobError {
  return new JobError(PROBLEMS[problem], {
    server: problem,
    message: explain?.(problem, details) ?? describe(problem, details, retryAfter),
    retryable: RETRYABLE.has(problem),
    diagnostic,
  });
}

export function isServerProblem(code: unknown): code is ServerProblem {
  return typeof code === "string" && Object.hasOwn(PROBLEMS, code);
}
