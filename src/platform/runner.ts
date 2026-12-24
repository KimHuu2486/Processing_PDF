import { abortable } from "../lib/abortable";
import { coreMessage } from "./messages";
import { describeError, fromJobErrorInfo, JobError, toJobError } from "./errors";
import type { JobOutput, OperationContext, Progress } from "./job";
import type { OperationRef } from "./operation";
import type { WorkerEvent, WorkerRequest } from "./operationHost";
import type { PrivacyPolicy, UploadPermit, UploadRequest } from "./policy";
import type { ServerOperation, ServerTransport } from "./server";

export type Execution<I> =
  | { readonly kind: "local"; readonly local: OperationRef<I> }
  | { readonly kind: "server"; readonly server: ServerOperation<I> }
  | {
      readonly kind: "hybrid";
      readonly local: OperationRef<I>;
      readonly server: ServerOperation<I>;
      /** Advice only: Local-only Mode and a build without a server always run the local operation. */
      prefer(input: I): "local" | "server";
    };

export interface JobHandle {
  readonly result: Promise<JobOutput>;
  /** Stops this job only. Does nothing once the job has settled. */
  cancel(): void;
}

export interface JobOptions {
  onProgress?: (progress: Progress) => void;
  /**
   * The consent given for a whole run. The job then asks nothing, and it waits instead of failing
   * when the server takes no more jobs for now.
   */
  permit?: UploadPermit;
}

export interface JobRunner {
  /**
   * Loads an operation ahead of its first use, so an open tool keeps working
   * offline. Returns a function that releases the idle worker.
   */
  prepare(ref: OperationRef<never>): () => void;
  start<I>(execution: Execution<I>, input: I, options?: JobOptions): JobHandle;
  /** Whether a job with this input would upload its file. */
  willUpload<I>(execution: Execution<I>, input: I): boolean;
  /** Asks once for several uploads. Rejects without asking when the server cannot be used now. */
  requestPermit(request: UploadRequest): Promise<UploadPermit>;
}

export interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerEvent>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(request: WorkerRequest): void;
  terminate(): void;
}

export interface JobRunnerOptions {
  createWorker(): WorkerLike;
  policy: PrivacyPolicy;
  transport: ServerTransport;
  /** Local and server jobs are limited separately, each to this many. */
  concurrency?: number;
}

/** First come, first served. A waiting entry can be aborted. */
function createLane(limit: number) {
  const waiting: Array<() => void> = [];
  let active = 0;

  function release() {
    active -= 1;
    waiting.shift()?.();
  }

  return async function enter(signal: AbortSignal, onWait: () => void): Promise<() => void> {
    if (active >= limit) {
      onWait();
      await new Promise<void>((resolve, reject) => {
        const abort = () => {
          waiting.splice(waiting.indexOf(resume), 1);
          reject(signal.reason);
        };
        const resume = () => {
          signal.removeEventListener("abort", abort);
          active += 1;
          resolve();
        };
        waiting.push(resume);
        signal.addEventListener("abort", abort, { once: true });
      });
    } else {
      active += 1;
    }
    return release;
  };
}

export function createJobRunner({
  createWorker,
  policy,
  transport,
  concurrency = 1,
}: JobRunnerOptions): JobRunner {
  const enterLocal = createLane(concurrency);
  const enterServer = createLane(concurrency);
  /** Number of open tools per operation. */
  const prepared = new Map<string, number>();
  /** At most one loaded, unused worker per prepared operation. */
  const idle = new Map<string, WorkerLike>();

  function discard(id: string, worker: WorkerLike) {
    worker.terminate();
    if (idle.get(id) === worker) idle.delete(id);
  }

  function keepIdle(id: string, worker: WorkerLike) {
    worker.onmessage = ({ data }) => {
      if (data.type === "error") discard(id, worker);
    };
    worker.onerror = () => discard(id, worker);
    idle.set(id, worker);
  }

  function warm(id: string) {
    if (!prepared.has(id) || idle.has(id)) return;
    const worker = createWorker();
    keepIdle(id, worker);
    worker.postMessage({ type: "prepare", operation: id });
  }

  function runInWorker(id: string, input: unknown, context: OperationContext): Promise<JobOutput> {
    const worker = idle.get(id) ?? createWorker();
    idle.delete(id);
    return new Promise<JobOutput>((resolve, reject) => {
      const stop = (error: unknown) => {
        context.signal.removeEventListener("abort", abort);
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        reject(error);
        warm(id);
      };
      const abort = () => stop(context.signal.reason);
      context.signal.addEventListener("abort", abort, { once: true });
      worker.onerror = (event) =>
        stop(new JobError("internal", { message: coreMessage("core.error.worker"), diagnostic: event.message }));
      worker.onmessage = ({ data }) => {
        if (data.type === "progress") {
          context.progress(data.progress);
        } else if (data.type === "error") {
          stop(fromJobErrorInfo(data.error));
        } else {
          context.signal.removeEventListener("abort", abort);
          if (prepared.has(id) && !idle.has(id)) keepIdle(id, worker);
          else worker.terminate();
          resolve(data.output);
        }
      };
      try {
        worker.postMessage({ type: "run", operation: id, input });
      } catch (error) {
        stop(new JobError("internal", { message: coreMessage("core.error.worker"), diagnostic: describeError(error) }));
      }
    });
  }

  function willUpload<I>(execution: Execution<I>, input: I): boolean {
    if (execution.kind !== "hybrid") return execution.kind === "server";
    return transport.isConfigured && !policy.localOnly && execution.prefer(input) === "server";
  }

  function checkUpload() {
    if (policy.localOnly) throw new JobError("local-only");
    transport.checkConnection();
  }

  async function runOnServer<I>(
    server: ServerOperation<I>,
    input: I,
    context: OperationContext,
    permit: UploadPermit | undefined,
  ) {
    checkUpload();
    if (permit) {
      const grant = permit.grant([server.toRequest(input).file]);
      return transport.run(server, input, grant, { ...context, isPatient: true });
    }
    const { file, password } = server.toRequest(input);
    context.progress({ phase: "queued", fraction: null, message: coreMessage("core.job.consent") });
    const question = { tool: server.title, files: [file], hasPassword: Boolean(password), signal: context.signal };
    const grant = await abortable(policy.requestUpload(question), context.signal);
    return transport.run(server, input, grant, context);
  }

  async function run<I>(
    execution: Execution<I>,
    input: I,
    context: OperationContext,
    permit: UploadPermit | undefined,
  ): Promise<JobOutput> {
    const onServer = willUpload(execution, input);
    if (execution.kind !== "server") execution.local.validate(input);
    const leave = await (onServer ? enterServer : enterLocal)(context.signal, () =>
      context.progress({ phase: "queued", fraction: null }),
    );
    try {
      context.signal.throwIfAborted();
      if (execution.kind === "server" || (execution.kind === "hybrid" && onServer)) {
        return await runOnServer(execution.server, input, context, permit);
      }
      return await runInWorker(execution.local.id, input, context);
    } finally {
      leave();
    }
  }

  return {
    prepare({ id }) {
      prepared.set(id, (prepared.get(id) ?? 0) + 1);
      warm(id);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const users = (prepared.get(id) ?? 1) - 1;
        if (users > 0) {
          prepared.set(id, users);
          return;
        }
        prepared.delete(id);
        const worker = idle.get(id);
        if (worker) discard(id, worker);
      };
    },
    willUpload,
    async requestPermit(request) {
      checkUpload();
      return policy.requestPermit(request);
    },
    start(execution, input, { onProgress, permit } = {}) {
      const controller = new AbortController();
      const { signal } = controller;
      const result = run(execution, input, {
        signal,
        progress: (progress) => {
          if (!signal.aborted) onProgress?.(progress);
        },
      }, permit).catch((error: unknown) => {
        throw toJobError(error);
      });
      return {
        result,
        cancel: () => controller.abort(new JobError("cancelled")),
      };
    },
  };
}
