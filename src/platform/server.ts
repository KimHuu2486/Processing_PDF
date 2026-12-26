import { JobError, describeError, toJobError } from "./errors";
import type { InputFile, JobOutput, OperationContext } from "./job";
import { coreMessage, type Localized } from "./messages";
import { MAX_KEPT_MINUTES, redeemUploadGrant, type UploadGrant } from "./policy";
import { isServerProblem, serverError, type ExplainProblem, type ProblemOptions, type ServerProblem } from "./serverErrors";
import { keepScreenOn } from "./wakeLock";

// This is the only module that may use the network. ESLint enforces it.
// The interface of the server is described in docs/API.md.

export interface ServerRequest {
  readonly file: InputFile;
  readonly options?: Readonly<Record<string, unknown>>;
  readonly password?: string;
}

export interface ServerResult {
  readonly blob: Blob;
  readonly pages: number | null;
  /** What the tool found and changed, as described in docs/API.md. */
  readonly report: Readonly<Record<string, unknown>>;
}

export interface ServerOperation<I> {
  /** Name of the tool in the API, which can depend on the settings. */
  readonly tool: string | ((input: I) => string);
  /** Named in the consent question. */
  readonly title: Localized;
  toRequest(input: I): ServerRequest;
  toOutput(result: ServerResult, input: I): JobOutput;
  readonly explain?: ExplainProblem;
}

export interface ServerTransport {
  /** False when the build has no server. */
  readonly isConfigured: boolean;
  /** Throws when a job cannot work now, so that nobody is asked for a consent in vain. */
  checkConnection(): void;
  /**
   * Starts a sleeping server ahead of a job. Sends no information about the user or a file. Does
   * nothing in Local-only Mode. Returns a function that ends the attempts.
   */
  prewarm(): () => void;
  /** Uploads the file once. It is sent again only when the server refused to take it and the job is patient. */
  run<I>(
    operation: ServerOperation<I>,
    input: I,
    grant: UploadGrant,
    context: OperationContext,
  ): Promise<JobOutput>;
}

export interface ServerTransportOptions {
  /** Undefined when the build has no server. */
  readonly origin: string | undefined;
  /** Aborts when Local-only Mode is turned on. */
  readonly blocked: AbortSignal;
}

const SECOND = 1000;
/** A sleeping server needs about a minute. */
const WAKE_LIMIT_MS = 120 * SECOND;
const MAX_WAKE_PAUSE_MS = 5 * SECOND;
/** The server sleeps after 15 minutes without requests. */
const AWAKE_MS = 5 * 60 * SECOND;
/**
 * Asked until the server is awake. Not `/health`: EasyPrivacy, which Brave and many content blockers
 * use, blocks that address on onrender.com.
 */
const WAKE_PATH = "/v1/capabilities";
/** One attempt of a small request. Uploads and downloads have their own limits. */
const REQUEST_TIMEOUT_MS = 20 * SECOND;
/** Longer than the server's own limit, so that its answer comes first. */
const UPLOAD_TIMEOUT_MS = 180 * SECOND;
const FIRST_POLL_MS = SECOND;
/** When the server does not say when it takes the next job. */
const DEFAULT_TURN_SECONDS = 30;

interface Capabilities {
  readonly retentionSeconds: number;
  readonly leaseSeconds: number;
  readonly pollSeconds: number;
  readonly tools: readonly { id: string; available: boolean; maxBytes: number }[];
}

interface JobStatus {
  readonly status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  readonly stage: string | null;
  readonly position: number | null;
  readonly result?: { bytes: number; pages: number | null; report: Record<string, unknown> | null };
  readonly error?: ErrorBody;
}

interface ErrorBody {
  readonly code: string;
  readonly details?: Record<string, unknown>;
}

/** A failure on the way to its text, which the tool may still replace. */
class Problem extends Error {
  readonly code: ServerProblem;
  readonly options: ProblemOptions;

  constructor(code: ServerProblem, options: ProblemOptions = {}) {
    super(code);
    this.code = code;
    this.options = options;
  }
}

const CONNECTION_PROBLEMS: ReadonlySet<ServerProblem> = new Set<ServerProblem>([
  "unreachable",
  "upload-interrupted",
  "connection-lost",
  "server-restarting",
  "job-not-found",
  "tool-not-found",
  "tool-unavailable",
]);

/** No answer from the server, or one that a proxy in front of it gave. */
class NoAnswer extends Error {}

function pause(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", stop, { once: true });
  });
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function toProblem(status: number, body: string, retryAfter: string | null): Error {
  const error = parseObject(body)?.error as ErrorBody | undefined;
  const seconds = Number(retryAfter);
  const options: ProblemOptions = {
    details: error?.details,
    retryAfter: retryAfter && seconds >= 0 ? seconds : undefined,
    diagnostic: `HTTP ${status} ${error?.code ?? "without an error code"}`,
  };
  if (isServerProblem(error?.code)) return new Problem(error.code, options);
  if (status === 429) return new Problem("rate-limited", options);
  return new NoAnswer(options.diagnostic);
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

interface UploadAnswer {
  readonly status: number;
  readonly body: string;
  readonly retryAfter: string | null;
}

/** XMLHttpRequest, because `fetch` does not report how much was sent. */
function upload(url: string, body: FormData, signal: AbortSignal, onProgress: (share: number) => void) {
  return new Promise<UploadAnswer>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => {
      request.abort();
      reject(signal.reason);
    };
    const settle = (action: () => void) => () => {
      signal.removeEventListener("abort", abort);
      action();
    };
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable && total > 0) onProgress(loaded / total);
    };
    request.onload = settle(() =>
      resolve({
        status: request.status,
        body: request.responseText,
        retryAfter: request.getResponseHeader("Retry-After"),
      }),
    );
    request.onerror = settle(() => reject(new Problem("upload-interrupted")));
    request.ontimeout = settle(() => reject(new Problem("upload-timeout")));
    request.open("POST", url);
    request.timeout = UPLOAD_TIMEOUT_MS;
    if (signal.aborted) return reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    request.send(body);
  });
}

const STAGES: Readonly<Record<string, Parameters<typeof coreMessage>[0]>> = {
  starting: "core.job.server-checking",
  checking: "core.job.server-checking",
  processing: "core.job.server-processing",
  validating: "core.job.server-validating",
};

export function createServerTransport({ origin, blocked }: ServerTransportOptions): ServerTransport {
  let capabilities: Capabilities | null = null;
  let awakeUntil = 0;
  let waking: { startedAt: number; done: Promise<void>; users: number; stop: AbortController } | null = null;

  function send(path: string, init: { method?: string; token?: string; keepalive?: boolean; signal?: AbortSignal } = {}) {
    const { method = "GET", token, keepalive, signal } = init;
    return fetch(`${origin}${path}`, {
      method,
      // A token never goes into an address, where proxies and histories would keep it.
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      keepalive,
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      cache: "no-store",
    });
  }

  /** One small JSON request. Throws a Problem, or NoAnswer when it may work a moment later. */
  async function getJson(path: string, signal: AbortSignal, token?: string): Promise<Record<string, unknown>> {
    let response: Response;
    let text: string;
    try {
      response = await send(path, {
        token,
        signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
      });
      text = await response.text();
    } catch (error) {
      signal.throwIfAborted();
      throw new NoAnswer(describeError(error));
    }
    if (!response.ok) throw toProblem(response.status, text, response.headers.get("Retry-After"));
    const body = parseObject(text);
    if (!body) throw new NoAnswer(`${path} did not return JSON`);
    return body;
  }

  async function wake(startedAt: number, signal: AbortSignal): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        // While it starts, the host answers with a page of its own or not at all.
        if (Array.isArray((await getJson(WAKE_PATH, signal)).tools)) {
          awakeUntil = Date.now() + AWAKE_MS;
          return;
        }
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof NoAnswer || error instanceof Problem)) throw error;
      }
      if (Date.now() - startedAt >= WAKE_LIMIT_MS) throw new Problem("unreachable");
      await pause(Math.min(SECOND * 2 ** attempt, MAX_WAKE_PAUSE_MS), signal);
    }
  }

  /** Joins the running attempt or starts one. It ends when its last user leaves. */
  function joinWaking() {
    if (!waking) {
      const stop = new AbortController();
      const startedAt = Date.now();
      const done = wake(startedAt, AbortSignal.any([stop.signal, blocked])).finally(() => {
        if (waking === started) waking = null;
      });
      done.catch(() => {});
      const started = { startedAt, done, users: 0, stop };
      waking = started;
    }
    const joined = waking;
    joined.users += 1;
    let hasLeft = false;
    return {
      startedAt: joined.startedAt,
      done: joined.done,
      leave() {
        if (hasLeft) return;
        hasLeft = true;
        joined.users -= 1;
        if (joined.users > 0) return;
        if (waking === joined) waking = null;
        joined.stop.abort(new JobError("cancelled"));
      },
    };
  }

  async function waitUntilReady(signal: AbortSignal, context: OperationContext) {
    if (Date.now() < awakeUntil) return;
    const attempt = joinWaking();
    context.progress({ phase: "waking", fraction: null, startedAt: attempt.startedAt });
    try {
      await new Promise<void>((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        attempt.done.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
      });
    } finally {
      attempt.leave();
    }
  }

  async function checkTool(tool: string, file: InputFile, signal: AbortSignal): Promise<Capabilities> {
    capabilities ??= (await getJson(WAKE_PATH, signal)) as unknown as Capabilities;
    const offered = capabilities.tools.find(({ id }) => id === tool);
    if (capabilities.retentionSeconds > MAX_KEPT_MINUTES * 60) {
      throw new Problem("tool-unavailable", { diagnostic: "The server keeps files longer than promised" });
    }
    if (!offered?.available) throw new Problem("tool-unavailable");
    if (file.blob.size > offered.maxBytes) {
      throw new Problem("file-too-large", { details: { maxBytes: offered.maxBytes } });
    }
    return capabilities;
  }

  async function submit(tool: string, request: ServerRequest, signal: AbortSignal, context: OperationContext) {
    const { file, options, password } = request;
    const body = new FormData();
    // Only the type of the file matters to the server, so its name stays here.
    const extension = /\.[a-z0-9]{1,5}$/i.exec(file.name)?.[0].toLowerCase() ?? "";
    body.append("file", file.blob, `document${extension}`);
    if (options) body.append("options", JSON.stringify(options));
    if (password) body.append("password", password);

    const report = (fraction: number) => context.progress({ phase: "uploading", fraction });
    report(0);
    const answer = await upload(`${origin}/v1/jobs/${tool}`, body, signal, report);
    if (answer.status !== 202) throw toProblem(answer.status, answer.body, answer.retryAfter);
    const { jobId, token } = parseObject(answer.body) ?? {};
    if (typeof jobId !== "string" || !/^[0-9a-f]{32}$/.test(jobId) || typeof token !== "string") {
      throw new Problem("internal-error", { diagnostic: "The server accepted a job without naming it" });
    }
    return { path: `/v1/jobs/${jobId}`, token };
  }

  /**
   * Hands the job in as soon as the server takes one more. The server refused the earlier attempts
   * without keeping the file, so sending it again stays within the consent.
   */
  async function submitInTurn(tool: string, request: ServerRequest, signal: AbortSignal, context: OperationContext) {
    for (;;) {
      try {
        return await submit(tool, request, signal, context);
      } catch (error) {
        const isFull = error instanceof Problem && (error.code === "rate-limited" || error.code === "queue-full");
        if (!context.isPatient || !isFull) throw error;
        const seconds = Math.max(1, error.options.retryAfter ?? DEFAULT_TURN_SECONDS);
        const minutes = Math.max(1, Math.ceil(seconds / 60));
        context.progress({ phase: "queued", fraction: null, message: coreMessage("core.job.server-turn", { minutes }) });
        await pause(seconds * SECOND, signal);
        // It may have fallen asleep during a long pause.
        await waitUntilReady(signal, context);
      }
    }
  }

  /** Deletes the job when the user cancels, blocks uploads or closes the page. */
  function removeOnExit({ path, token }: { path: string; token: string }, signal: AbortSignal) {
    let isOpen = true;
    const forget = () => {
      isOpen = false;
      signal.removeEventListener("abort", remove);
      globalThis.removeEventListener("pagehide", remove);
    };
    const remove = () => {
      if (!isOpen) return;
      forget();
      // If this does not arrive, the server ends the job by itself because nobody asks for it.
      send(path, { method: "DELETE", token, keepalive: true }).catch(() => {});
    };
    signal.addEventListener("abort", remove, { once: true });
    globalThis.addEventListener("pagehide", remove);
    if (signal.aborted) remove();
    return { remove, forget };
  }

  /** Repeats a request about a job through short failures, but not beyond the server's own patience. */
  async function persist<T>(
    attempt: () => Promise<T>,
    limits: Capabilities,
    signal: AbortSignal,
    context: OperationContext,
  ): Promise<T> {
    let failingSince: number | null = null;
    for (;;) {
      try {
        return await attempt();
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof Problem && (error.code === "rate-limited" || error.code === "not-ready")) {
          await pause((error.options.retryAfter ?? limits.pollSeconds) * SECOND, signal);
          continue;
        }
        if (!(error instanceof NoAnswer)) throw error;
        failingSince ??= Date.now();
        if (Date.now() - failingSince >= limits.leaseSeconds * SECOND) {
          throw new Problem("connection-lost", { diagnostic: error.message });
        }
        context.progress({ phase: "processing", fraction: null, message: coreMessage("core.job.reconnecting") });
        await pause(limits.pollSeconds * SECOND, signal);
      }
    }
  }

  function showStatus({ status, stage, position }: JobStatus, context: OperationContext) {
    if (status === "queued") {
      const count = position ?? 0;
      const message = count > 0 ? coreMessage("core.job.queued-behind", { count }) : undefined;
      context.progress({ phase: "queued", fraction: null, message });
    } else if (status === "running") {
      const message = coreMessage(STAGES[stage ?? ""] ?? "core.job.server-processing");
      context.progress({ phase: "processing", fraction: null, message });
    }
  }

  type Job = Awaited<ReturnType<typeof submit>>;

  async function finish({ path, token }: Job, limits: Capabilities, signal: AbortSignal, context: OperationContext) {
    const ask = () => getJson(path, signal, token) as Promise<unknown> as Promise<JobStatus>;
    for (let wait = FIRST_POLL_MS; ; wait = limits.pollSeconds * SECOND) {
      await pause(wait, signal);
      const status = await persist(ask, limits, signal, context);
      showStatus(status, context);
      if (status.status === "succeeded" && status.result) return status.result;
      if (status.status === "failed" || status.status === "cancelled") {
        const { code, details } = status.error ?? { code: status.status };
        throw new Problem(isServerProblem(code) ? code : "internal-error", { details, diagnostic: code });
      }
    }
  }

  /** The server sends a result once and forgets the job when it starts to send. */
  async function download(job: Job, bytes: number, limits: Capabilities, signal: AbortSignal, context: OperationContext) {
    context.progress({ phase: "saving", fraction: null, message: coreMessage("core.job.downloading") });
    // By then the server has deleted the result, so waiting longer is pointless.
    const patience = AbortSignal.any([signal, AbortSignal.timeout(limits.retentionSeconds * SECOND)]);
    const response = await persist(
      async () => {
        let answer: Response;
        try {
          answer = await send(`${job.path}/result`, { token: job.token, signal: patience });
        } catch (error) {
          signal.throwIfAborted();
          throw new NoAnswer(describeError(error));
        }
        if (answer.ok) return answer;
        const problem = toProblem(answer.status, await answer.text().catch(() => ""), answer.headers.get("Retry-After"));
        // The job had a result a moment ago, so an attempt reached the server although its answer
        // did not get here. The browser can repeat a request without telling.
        const isGone = problem instanceof Problem && problem.code === "job-not-found";
        throw isGone ? new Problem("download-interrupted") : problem;
      },
      limits,
      signal,
      context,
    );
    let blob: Blob;
    try {
      blob = await response.blob();
    } catch (error) {
      signal.throwIfAborted();
      throw new Problem("download-interrupted", { diagnostic: describeError(error) });
    }
    if (blob.size !== bytes) throw new Problem("download-interrupted", { diagnostic: `${blob.size} of ${bytes} bytes` });
    return blob;
  }

  function checkConnection() {
    if (!origin) throw serverError("tool-unavailable", { diagnostic: "This build has no server" });
    if (isOffline()) throw serverError("offline");
  }

  return {
    isConfigured: origin !== undefined,
    checkConnection,
    prewarm() {
      if (!origin || blocked.aborted || isOffline() || Date.now() < awakeUntil) return () => {};
      return joinWaking().leave;
    },
    async run(operation, input, grant, context) {
      const request = operation.toRequest(input);
      const tool = typeof operation.tool === "string" ? operation.tool : operation.tool(input);
      const revoked = redeemUploadGrant(grant, [request.file]);
      checkConnection();
      const signal = AbortSignal.any([context.signal, revoked]);
      let exit: ReturnType<typeof removeOnExit> | undefined;
      const releaseScreen = keepScreenOn();
      try {
        await waitUntilReady(signal, context);
        const check = () => checkTool(tool, request.file, signal);
        const limits = await check().catch(async (error: unknown) => {
          if (!(error instanceof NoAnswer)) throw error;
          // It stopped since it last answered. The file is still here, so waiting again is safe.
          awakeUntil = 0;
          await waitUntilReady(signal, context);
          return check();
        });
        const job = await submitInTurn(tool, request, signal, context);
        exit = removeOnExit(job, signal);
        const { bytes, pages, report } = await finish(job, limits, signal, context);
        const blob = await download(job, bytes, limits, signal, context);
        exit.forget();
        return operation.toOutput({ blob, pages, report: report ?? {} }, input);
      } catch (error) {
        exit?.remove();
        if (signal.aborted) throw toJobError(signal.reason);
        const failure =
          error instanceof NoAnswer ? new Problem("unreachable", { diagnostic: error.message }) : error;
        if (!(failure instanceof Problem)) throw toJobError(error);
        const isLost = CONNECTION_PROBLEMS.has(failure.code);
        if (isLost) {
          // It may have gone to sleep, restarted or changed. The next job finds out.
          awakeUntil = 0;
          capabilities = null;
        }
        const problem = isLost && isOffline() ? "offline" : failure.code;
        throw serverError(problem, failure.options, operation.explain);
      } finally {
        releaseScreen();
      }
    },
  };
}
