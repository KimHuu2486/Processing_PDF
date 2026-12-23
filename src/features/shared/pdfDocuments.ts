import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

import { abortable } from "../../lib/abortable";
import { describeError, isAbortError, JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { getDocument } from "./pdfJs";

type QueuedLoad = { run: () => void };
const queue: QueuedLoad[] = [];
let active = 0;
const MAX_CONCURRENT_LOADS = 2;
/** PasswordResponses.INCORRECT_PASSWORD of PDF.js. */
const INCORRECT_PASSWORD = 2;

function pump() {
  while (active < MAX_CONCURRENT_LOADS && queue.length) queue.shift()!.run();
}

function schedule<T>(operation: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      const index = queue.indexOf(entry);
      if (index >= 0) queue.splice(index, 1);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const entry: QueuedLoad = { run: () => {
      signal?.removeEventListener("abort", abort);
      if (signal?.aborted) { abort(); return; }
      active++;
      void operation().then(resolve, reject).finally(() => { active--; pump(); });
    } };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    queue.push(entry);
    pump();
  });
}

function pdfReadError(error: unknown): unknown {
  if (error instanceof JobError || isAbortError(error)) return error;
  const diagnostic = describeError(error);
  const name = error && typeof error === "object" && "name" in error ? error.name : "";
  if (name === "PasswordException") {
    return new JobError("encrypted-pdf", { message: coreMessage("core.input.pdf-encrypted"), diagnostic });
  }
  if (name === "InvalidPDFException") {
    return new JobError("corrupt-pdf", { message: coreMessage("core.input.pdf-corrupt"), diagnostic });
  }
  return new JobError("internal", { message: coreMessage("core.input.pdf-unreadable"), diagnostic });
}

/** Settles only when the user gives no password. */
function answerPassword(task: PDFDocumentLoadingTask, ask: (isRetry: boolean) => Promise<string | null>): Promise<never> {
  return new Promise((_, reject) => {
    task.onPassword = (submit: (password: string) => void, reason: number) => {
      void ask(reason === INCORRECT_PASSWORD).then((password) => {
        if (password !== null) submit(password);
        else reject(new JobError("encrypted-pdf", { message: coreMessage("core.error.password-needed") }));
      }, reject);
    };
  });
}

export type PdfDocumentHandle = {
  document: PDFDocumentProxy;
  close: () => Promise<void>;
};

/**
 * Asks for the password of a file. `isRetry` is true after a wrong one. Null gives up, which
 * rejects the loading with "password needed". Nothing here keeps the answer.
 */
export type AskPassword = (name: string, isRetry: boolean, signal?: AbortSignal) => Promise<string | null>;

export interface LoadOptions {
  /** Without it, a file with a password is refused. */
  askPassword?: AskPassword;
  /** Shows what can be read of a damaged file. Only for screens that write nothing. */
  isTolerant?: boolean;
}

export function loadPdfDocument(
  file: File,
  signal?: AbortSignal,
  { askPassword, isTolerant = false }: LoadOptions = {},
): Promise<PdfDocumentHandle> {
  return schedule(async () => {
    let task: PDFDocumentLoadingTask | undefined;
    let closing: Promise<void> | undefined;
    const close = () => {
      signal?.removeEventListener("abort", onAbort);
      return closing ??= task?.destroy() ?? Promise.resolve();
    };
    const onAbort = () => { void close().catch(() => {}); };
    try {
      signal?.throwIfAborted();
      if (!file.size) {
        throw new JobError("empty-pdf", { message: coreMessage("core.input.empty-pdf-file") });
      }
      const bytes = await abortable(file.arrayBuffer(), signal);
      signal?.throwIfAborted();
      task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: !isTolerant });
      signal?.addEventListener("abort", onAbort, { once: true });
      const refused = askPassword && answerPassword(task, (isRetry) => askPassword(file.name, isRetry, signal));
      const document = await abortable(refused ? Promise.race([task.promise, refused]) : task.promise, signal);
      signal?.throwIfAborted();
      if (document.numPages < 1) {
        throw new JobError("empty-pdf", { message: coreMessage("core.input.pdf-without-pages") });
      }
      return { document, close };
    } catch (error) {
      await close().catch(() => {});
      signal?.throwIfAborted();
      throw pdfReadError(error);
    }
  }, signal);
}
