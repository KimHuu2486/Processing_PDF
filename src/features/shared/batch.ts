import { toJobError, toJobErrorInfo, type JobErrorInfo } from "../../platform/errors";
import type { OutputFile, Progress } from "../../platform/job";
import type { Localized, Message } from "../../platform/messages";
import type { UploadPermit } from "../../platform/policy";
import type { ResultFile } from "../../platform/useJob";
import { freeName } from "./freeName";

/** A message about one file, with the name of the step it comes from when there are several. */
export interface Remark {
  readonly step?: Localized;
  readonly message: Message;
}

export interface BatchOutput {
  readonly files: readonly OutputFile[];
  readonly notes?: readonly Remark[];
  readonly warnings?: readonly Remark[];
}

export interface BatchRow {
  readonly id: string;
  readonly name: string;
  readonly status: "waiting" | "working" | "done" | "failed" | "stopped";
  readonly progress: Progress | null;
  readonly error: JobErrorInfo | null;
  /** The step that failed, when there are several. */
  readonly failedStep: Localized | null;
  readonly files: readonly ResultFile[];
  readonly notes: readonly Remark[];
  readonly warnings: readonly Remark[];
}

export interface BatchState {
  /** `asking` while the user is asked whether the files may be uploaded. */
  readonly status: "idle" | "asking" | "running" | "finished";
  readonly rows: readonly BatchRow[];
  /** Why nothing could start, such as a missing connection. */
  readonly error: JobErrorInfo | null;
}

export interface BatchContext {
  readonly signal: AbortSignal;
  readonly progress: (progress: Progress) => void;
  readonly permit: UploadPermit | undefined;
}

export interface BatchPlan<T> {
  readonly items: readonly T[];
  /** Asks for everything that the run may upload. Left out when nothing is uploaded. */
  readonly requestPermit?: (items: readonly T[], signal: AbortSignal) => Promise<UploadPermit | undefined>;
  readonly run: (item: T, context: BatchContext) => Promise<BatchOutput>;
}

/** An error of one step of several. */
export class StepError extends Error {
  readonly step: Localized;
  readonly reason: unknown;

  constructor(step: Localized, reason: unknown) {
    super(step.en);
    this.step = step;
    this.reason = reason;
  }
}

const IDLE: BatchState = { status: "idle", rows: [], error: null };
const FRESH = { progress: null, error: null, failedStep: null, files: [], notes: [], warnings: [] } as const;
/** With these the files after it would fail the same way, some of them after a long wait. */
const ENDS_ALL: ReadonlySet<string | undefined> = new Set(["offline", "unreachable", "daily-limit", "tool-unavailable"]);

const isOpen = ({ status }: BatchRow) => status === "waiting" || status === "working";

/**
 * Handles files one after the other. A file that fails or is cancelled never stops the others.
 * Finished files are kept until `reset`, which also frees their addresses.
 */
export function createBatch<T extends { readonly id: string; readonly name: string }>() {
  let state = IDLE;
  let plan: BatchPlan<T> | null = null;
  /** Ends the whole run; replaced by every start. */
  let all: AbortController | null = null;
  let current: { id: string; controller: AbortController } | null = null;
  const listeners = new Set<() => void>();

  function set(next: Partial<BatchState>) {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  }
  const change = (id: string, next: Partial<BatchRow>) =>
    set({ rows: state.rows.map((row) => (row.id === id ? { ...row, ...next } : row)) });
  const free = (rows: readonly BatchRow[]) =>
    rows.forEach(({ files }) => files.forEach(({ url }) => URL.revokeObjectURL(url)));

  async function work(item: T, permit: UploadPermit | undefined, run: AbortController) {
    const controller = new AbortController();
    current = { id: item.id, controller };
    change(item.id, { status: "working" });
    const signal = AbortSignal.any([run.signal, controller.signal]);
    try {
      const output = await plan!.run(item, {
        signal,
        permit,
        progress: (progress) => {
          if (!signal.aborted) change(item.id, { progress });
        },
      });
      signal.throwIfAborted();
      const taken = new Set(state.rows.flatMap(({ files }) => files.map(({ name }) => name.toLowerCase())));
      const files = output.files.map(({ name, mimeType, blob }) => ({
        name: freeName(name, taken),
        mimeType,
        blob,
        size: blob.size,
        url: URL.createObjectURL(blob),
      }));
      const { notes = [], warnings = [] } = output;
      change(item.id, { ...FRESH, status: "done", files, notes, warnings });
    } catch (reason) {
      // A run that was replaced has no rows any more.
      if (all !== run) return;
      if (signal.aborted) {
        change(item.id, { ...FRESH, status: "stopped" });
        return;
      }
      const failedStep = reason instanceof StepError ? reason.step : null;
      const error = toJobErrorInfo(reason instanceof StepError ? reason.reason : reason);
      console.error(`Job failed: ${error.code}`, error.diagnostic ?? "");
      change(item.id, { ...FRESH, status: "failed", error, failedStep });
      if (error.code === "local-only" || ENDS_ALL.has(error.server)) {
        set({
          rows: state.rows.map((row) =>
            row.status === "waiting" ? { ...row, status: "failed", error, failedStep } : row,
          ),
        });
      }
    } finally {
      if (current?.controller === controller) current = null;
    }
  }

  async function start(items: readonly T[]) {
    if (!plan || all) return;
    const run = new AbortController();
    all = run;
    try {
      const permit = plan.requestPermit && (await plan.requestPermit(items, run.signal));
      if (all !== run) return;
      set({ status: "running" });
      for (const item of items) {
        if (run.signal.aborted) break;
        if (state.rows.find(({ id }) => id === item.id)?.status === "waiting") await work(item, permit, run);
        if (all !== run) return;
      }
      finish();
    } catch (reason) {
      if (all !== run) return;
      const error = toJobError(reason).info;
      finish(error.code === "cancelled" ? null : error);
    } finally {
      if (all === run) all = null;
    }
  }

  function finish(error: JobErrorInfo | null = null) {
    const rows = state.rows.map((row) => (isOpen(row) ? { ...row, ...FRESH, status: "stopped" as const } : row));
    // Nothing happened, so the screen goes back to its settings.
    if (rows.every(({ status }) => status === "stopped")) set({ ...IDLE, error });
    else set({ status: "finished", rows, error });
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    start(next: BatchPlan<T>) {
      if (all) return;
      free(state.rows);
      plan = next;
      const rows = next.items.map(({ id, name }): BatchRow => ({ id, name, status: "waiting", ...FRESH }));
      set({ status: next.requestPermit ? "asking" : "running", rows, error: null });
      void start(next.items);
    },
    /**
     * Does the files again that failed or were cancelled. Finished results stay. `next` is the
     * same plan with something that was missing, such as a password.
     */
    retry(next?: BatchPlan<T>) {
      if (all || !plan) return;
      plan = next ?? plan;
      const left = new Set(
        state.rows.filter(({ status }) => status === "failed" || status === "stopped").map(({ id }) => id),
      );
      set({
        status: plan.requestPermit ? "asking" : "running",
        rows: state.rows.map((row) => (left.has(row.id) ? { ...row, ...FRESH, status: "waiting" } : row)),
        error: null,
      });
      void start(plan.items.filter(({ id }) => left.has(id)));
    },
    /** Ends the run. Results that are finished stay. */
    cancel() {
      all?.abort();
    },
    cancelOne(id: string) {
      if (current?.id === id) current.controller.abort();
      else if (state.rows.some((row) => row.id === id && row.status === "waiting")) {
        change(id, { status: "stopped" });
      }
    },
    reset() {
      const running = all;
      all = null;
      plan = null;
      running?.abort();
      free(state.rows);
      if (state !== IDLE) set(IDLE);
    },
  };
}

export type Batch<T extends { readonly id: string; readonly name: string }> = ReturnType<typeof createBatch<T>>;
