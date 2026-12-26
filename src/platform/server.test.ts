import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { InputFile, Progress } from "./job";
import { createPrivacyPolicy } from "./policy";
import { createServerTransport, type ServerOperation } from "./server";

const ORIGIN = "https://api.example.test";
const ID = "0123456789abcdef0123456789abcdef";
const JOB = `/v1/jobs/${ID}`;
const TOKEN = "secret-token";

const file: InputFile = { id: "1", name: "Lương tháng 3.pdf", blob: new Blob(["pdf"]) };
const operation: ServerOperation<InputFile> = {
  tool: "repair",
  title: { vi: "Thử", en: "Test" },
  toRequest: (input) => ({ file: input, options: { level: 2 }, password: "mật khẩu" }),
  toOutput: ({ blob, pages, report }) => ({
    files: [{ name: "out.pdf", mimeType: "application/pdf", blob }],
    notes: [{ key: "report", params: { pages: pages ?? 0, ...(report as object) } }],
  }),
};

const json = (body: unknown, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const failure = (code: string, status: number, headers = {}, details?: object) =>
  json({ error: { code, message: "", retryable: false, details } }, status, headers);
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const capabilities = (changes = {}) =>
  json({
    retentionSeconds: 600,
    leaseSeconds: 90,
    pollSeconds: 2,
    tools: [{ id: "repair", available: true, maxBytes: 1000 }],
    ...changes,
  });
const running = (stage = "processing") => json({ status: "running", stage, position: 0 });
const succeeded = (bytes = 6) =>
  json({ status: "succeeded", stage: null, position: null, result: { bytes, pages: 3, report: { found: 1 } } });

type Answer = () => Response | Promise<Response>;
interface Call { method: string; path: string; init: RequestInit }

/** A server whose answers to each address are used up in order; the last one repeats. */
function fakeServer(answers: Record<string, Answer[]>) {
  const calls: Call[] = [];
  const queues: Record<string, Answer[]> = {
    "GET /v1/capabilities": [() => capabilities()],
    [`GET ${JOB}`]: [() => succeeded()],
    [`GET ${JOB}/result`]: [() => new Response("result")],
    [`DELETE ${JOB}`]: [() => new Response(null, { status: 204 })],
    ...answers,
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const path = url.slice(ORIGIN.length);
    const method = init.method ?? "GET";
    calls.push({ method, path, init });
    const queue = queues[`${method} ${path}`];
    const answer = queue.length > 1 ? queue.shift()! : queue[0];
    return new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal!.reason));
      Promise.resolve(answer()).then(resolve, reject);
    });
  }));
  return { calls, count: (path: string, method = "GET") => calls.filter((call) => call.path === path && call.method === method).length };
}

class FakeUpload {
  static sent: FakeUpload[] = [];
  /** Null leaves the upload running. */
  static answer: { status: number; body: unknown; headers?: Record<string, string> } | "error" | null;
  upload: { onprogress?: (event: object) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  status = 0;
  responseText = "";
  timeout = 0;
  url = "";
  body!: FormData;
  aborted = false;
  open(_method: string, url: string) { this.url = url; }
  getResponseHeader(name: string) {
    const { answer } = FakeUpload;
    return answer && answer !== "error" ? (answer.headers?.[name] ?? null) : null;
  }
  abort() { this.aborted = true; }
  send(body: FormData) {
    this.body = body;
    FakeUpload.sent.push(this);
    this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
    const { answer } = FakeUpload;
    if (answer === null) return;
    queueMicrotask(() => {
      if (answer === "error") return this.onerror?.();
      this.status = answer.status;
      this.responseText = JSON.stringify(answer.body);
      this.onload?.();
    });
  }
}

const accepted = { status: 202, body: { jobId: ID, token: TOKEN, status: "queued", position: 0 } };

function setup({ origin = ORIGIN, isPatient = false } = {}) {
  const policy = createPrivacyPolicy({ confirmUpload: async () => true, enforce: () => {} });
  const transport = createServerTransport({ origin, blocked: policy.blocked });
  const seen: Progress[] = [];
  const controller = new AbortController();
  const start = async (changes: Partial<ServerOperation<InputFile>> = {}, input = file) => {
    const grant = await policy.requestUpload({ tool: operation.title, files: [input] });
    const result = transport.run({ ...operation, ...changes }, input, grant, {
      signal: controller.signal,
      progress: (progress) => seen.push(progress),
      isPatient,
    });
    result.catch(() => {});
    return result;
  };
  /** Runs a job to its end while the clock moves on. */
  const finish = async (...args: Parameters<typeof start>) => {
    const settled = start(...args).then((output) => ({ output }), (error: unknown) => ({ error }));
    await vi.advanceTimersByTimeAsync(700_000);
    return (await settled) as { output?: Awaited<ReturnType<typeof start>>; error?: { info: { server?: string; retryable: boolean; message: { key: string; params?: object } } } };
  };
  return { policy, transport, seen, controller, start, finish };
}

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom's own timeout signal does not follow the fake clock.
  vi.spyOn(AbortSignal, "timeout").mockImplementation((milliseconds) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("", "TimeoutError")), milliseconds);
    return controller.signal;
  });
  FakeUpload.sent = [];
  FakeUpload.answer = accepted;
  vi.stubGlobal("XMLHttpRequest", FakeUpload);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("a job on the server", () => {
  it("wakes the server, uploads once, waits and downloads the result", async () => {
    const server = fakeServer({ [`GET ${JOB}`]: [() => json({ status: "queued", stage: null, position: 2 }), () => running(), () => succeeded()] });
    const { finish, seen } = setup();
    const { output } = await finish();
    expect(output?.files[0].name).toBe("out.pdf");
    expect(output?.notes).toEqual([{ key: "report", params: { pages: 3, found: 1 } }]);
    expect(server.calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "GET /v1/capabilities", "GET /v1/capabilities", `GET ${JOB}`, `GET ${JOB}`, `GET ${JOB}`, `GET ${JOB}/result`,
    ]);
    expect(FakeUpload.sent).toHaveLength(1);
    expect(seen.map(({ phase }) => phase)).toEqual(["waking", "uploading", "uploading", "queued", "processing", "saving"]);
    expect(seen[2].fraction).toBe(0.5);
    expect(seen[3].message).toEqual({ key: "core.job.queued-behind", params: { count: 2 } });
  });

  it("can choose the tool of the server by the input", async () => {
    fakeServer({});
    const { finish } = setup();
    expect((await finish({ tool: ({ name }) => (name === file.name ? "repair" : "other") })).output).toBeDefined();
    expect(FakeUpload.sent[0].url).toBe(`${ORIGIN}/v1/jobs/repair`);
  });

  it("does not tell the server the name of the file", async () => {
    fakeServer({});
    await setup().finish();
    const [{ url, body }] = FakeUpload.sent;
    expect(url).toBe(`${ORIGIN}/v1/jobs/repair`);
    expect((body.get("file") as File).name).toBe("document.pdf");
    expect(body.get("options")).toBe('{"level":2}');
    expect(body.get("password")).toBe("mật khẩu");
  });

  it("sends the token in a header only, and no credentials", async () => {
    const server = fakeServer({});
    await setup().finish();
    for (const { path, init } of server.calls) {
      expect(path).not.toContain(TOKEN);
      expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
      expect(init.headers).toEqual(path.startsWith(JOB) ? { Authorization: `Bearer ${TOKEN}` } : undefined);
    }
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TOKEN);
  });

  it("sends nothing without a valid grant", async () => {
    const server = fakeServer({});
    const { transport } = setup();
    const context = { signal: new AbortController().signal, progress: () => {} };
    await expect(transport.run(operation, file, {} as never, context)).rejects.toMatchObject({ code: "local-only" });
    expect(server.calls).toEqual([]);
    expect(FakeUpload.sent).toEqual([]);
  });
});

describe("the screen", () => {
  function fakeWakeLock(request = vi.fn(async () => ({ release: vi.fn(async () => {}) }))) {
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
    return request;
  }
  const show = (state: string) => {
    Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  afterEach(() => {
    Reflect.deleteProperty(navigator, "wakeLock");
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("stays on until the job ends, also after the page was hidden", async () => {
    const request = fakeWakeLock();
    let end = false;
    fakeServer({ [`GET ${JOB}`]: [() => (end ? succeeded() : running())] });
    const result = setup().start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(request).toHaveBeenCalledExactlyOnceWith("screen");
    show("hidden");
    expect(request).toHaveBeenCalledOnce();
    show("visible");
    expect(request).toHaveBeenCalledTimes(2);
    end = true;
    await vi.advanceTimersByTimeAsync(5000);
    await result;
    const last = (await request.mock.results[1].value) as { release: () => void };
    expect(last.release).toHaveBeenCalled();
    show("visible");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("may turn off without an error when the browser refuses", async () => {
    const request = fakeWakeLock(vi.fn(() => Promise.reject(new DOMException("", "NotAllowedError"))));
    fakeServer({});
    expect((await setup().finish()).output?.files).toHaveLength(1);
    expect(request).toHaveBeenCalled();
  });
});

describe("a sleeping server", () => {
  it("is asked again until it answers, and only then gets the file", async () => {
    const server = fakeServer({
      "GET /v1/capabilities": [offline, () => new Response("<html>starting</html>"), () => new Response("", { status: 503 }), () => capabilities()],
    });
    const { start, seen } = setup();
    const job = start();
    const begun = Date.now();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(FakeUpload.sent).toHaveLength(0);
    expect(seen).toEqual([{ phase: "waking", fraction: null, startedAt: begun }]);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(job).resolves.toBeDefined();
    expect(server.count("/v1/capabilities")).toBe(5);
  });

  it("is woken through an address that content blockers let pass", async () => {
    const server = fakeServer({ "GET /health": [offline] });
    const { finish } = setup();
    expect((await finish()).output).toBeDefined();
    expect(server.count("/health")).toBe(0);
  });

  it("is given up after two minutes, without an upload", async () => {
    fakeServer({ "GET /v1/capabilities": [offline] });
    const { error } = await setup().finish();
    expect(error?.info).toMatchObject({ server: "unreachable", retryable: true });
    expect(FakeUpload.sent).toHaveLength(0);
  });

  it("is waited for again when it stopped since it last answered", async () => {
    const { calls } = fakeServer({
      "GET /v1/capabilities": [() => capabilities(), offline, offline, () => capabilities()],
    });
    const { transport, finish, seen } = setup();
    transport.prewarm();
    await vi.advanceTimersByTimeAsync(0);
    expect((await finish()).output).toBeDefined();
    expect(calls.slice(0, 5).map(({ path }) => path)).toEqual([
      "/v1/capabilities", "/v1/capabilities", "/v1/capabilities", "/v1/capabilities", "/v1/capabilities",
    ]);
    expect(seen[0].phase).toBe("waking");
    expect(FakeUpload.sent).toHaveLength(1);
  });

  it("is woken ahead of a job, which then joins the same attempt", async () => {
    const server = fakeServer({ "GET /v1/capabilities": [offline, () => capabilities()] });
    const { transport, start } = setup();
    transport.prewarm();
    await vi.advanceTimersByTimeAsync(500);
    const job = start();
    await vi.advanceTimersByTimeAsync(5_000);
    await job;
    expect(server.count("/v1/capabilities")).toBe(3);
  });

  it("is left alone when the tool is closed", async () => {
    const server = fakeServer({ "GET /v1/capabilities": [offline] });
    const leave = setup().transport.prewarm();
    await vi.advanceTimersByTimeAsync(500);
    leave();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.count("/v1/capabilities")).toBe(1);
  });

  it("is never contacted in Local-only Mode, nor after it is turned on", async () => {
    const server = fakeServer({ "GET /v1/capabilities": [offline] });
    const { transport, policy } = setup();
    transport.prewarm();
    await vi.advanceTimersByTimeAsync(500);
    policy.setLocalOnly(true);
    transport.prewarm();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.count("/v1/capabilities")).toBe(1);
  });

  it("is not asked again right after a job", async () => {
    const server = fakeServer({});
    const { finish, start } = setup();
    void finish;
    const first = start();
    await vi.advanceTimersByTimeAsync(5_000);
    await first;
    const second = start();
    await vi.advanceTimersByTimeAsync(5_000);
    await second;
    // Once to wake it, once for its tools.
    expect(server.count("/v1/capabilities")).toBe(2);
  });
});

describe("checks before the upload", () => {
  it.each([
    ["a build without a server", undefined, "tool-unavailable"],
    ["a device without a network", ORIGIN, "offline"],
  ])("refuses %s", (_name, origin, problem) => {
    fakeServer({});
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const policy = createPrivacyPolicy({ confirmUpload: async () => true, enforce: () => {} });
    const transport = createServerTransport({ origin, blocked: policy.blocked });
    expect(() => transport.checkConnection()).toThrow(expect.objectContaining({ info: expect.objectContaining({ server: problem }) }));
    transport.prewarm();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ["a tool that is switched off", { tools: [{ id: "repair", available: false, maxBytes: 9 }] }, "tool-unavailable"],
    ["an unknown tool", { tools: [] }, "tool-unavailable"],
    ["a server that keeps files longer than promised", { retentionSeconds: 601 }, "tool-unavailable"],
    ["a file above the limit", { tools: [{ id: "repair", available: true, maxBytes: 2 }] }, "file-too-large"],
  ])("does not send a file to %s", async (_name, changes, problem) => {
    fakeServer({ "GET /v1/capabilities": [() => capabilities(changes)] });
    const { error } = await setup().finish();
    expect(error?.info.server).toBe(problem);
    expect(FakeUpload.sent).toHaveLength(0);
  });
});

describe("refusals and failures", () => {
  it("reports a full queue without sending the file a second time", async () => {
    fakeServer({});
    FakeUpload.answer = { status: 429, body: { error: { code: "queue-full" } }, headers: { "Retry-After": "30" } };
    const { error } = await setup().finish();
    expect(error?.info).toMatchObject({ server: "queue-full", retryable: true });
    expect(FakeUpload.sent).toHaveLength(1);
  });

  it("says how long to wait after too many jobs", async () => {
    fakeServer({});
    FakeUpload.answer = { status: 429, body: { error: { code: "rate-limited" } }, headers: { "Retry-After": "61" } };
    const { error } = await setup().finish();
    expect(error?.info.message).toEqual({ key: "core.server.rate-limited-for", params: { minutes: 2 } });
  });

  it("waits for its turn when the job is one of many", async () => {
    fakeServer({});
    const refusal = { status: 429, body: { error: { code: "rate-limited" } }, headers: { "Retry-After": "120" } };
    FakeUpload.answer = refusal;
    const { start, seen } = setup({ isPatient: true });
    const job = start();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(seen.at(-1)).toEqual({ phase: "queued", fraction: null, message: { key: "core.job.server-turn", params: { minutes: 2 } } });
    expect(FakeUpload.sent).toHaveLength(1);
    FakeUpload.answer = accepted;
    await vi.advanceTimersByTimeAsync(130_000);
    await expect(job).resolves.toBeDefined();
    expect(FakeUpload.sent).toHaveLength(2);
  });

  it("stops waiting for its turn when it is cancelled", async () => {
    fakeServer({});
    FakeUpload.answer = { status: 429, body: { error: { code: "queue-full" } }, headers: {} };
    const { start, controller } = setup({ isPatient: true });
    const job = start();
    await vi.advanceTimersByTimeAsync(5_000);
    controller.abort(new DOMException("", "AbortError"));
    await expect(job).rejects.toMatchObject({ code: "cancelled" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeUpload.sent).toHaveLength(1);
  });

  it("reports a failed job in the words of the tool, and deletes it", async () => {
    const details = { rules: ["6.2"] };
    const server = fakeServer({ [`GET ${JOB}`]: [() => json({ status: "failed", stage: null, position: null, error: { code: "validation-failed", details } })] });
    const explain = vi.fn(() => ({ key: "own.text" }));
    const { error } = await setup().finish({ explain });
    expect(explain).toHaveBeenCalledWith("validation-failed", details);
    expect(error?.info).toMatchObject({ server: "validation-failed", retryable: false, message: { key: "own.text" } });
    expect(server.count(JOB, "DELETE")).toBe(1);
  });

  it("does not take a job the server gave up for a cancel by the user", async () => {
    fakeServer({ [`GET ${JOB}`]: [() => json({ status: "cancelled", stage: null, position: null, error: { code: "cancelled" } })] });
    const { error } = await setup().finish();
    expect(error).toMatchObject({ info: { code: "timeout", server: "cancelled", retryable: true } });
  });

  it("reports an interrupted upload", async () => {
    fakeServer({});
    FakeUpload.answer = "error";
    const { error } = await setup().finish();
    expect(error?.info.server).toBe("upload-interrupted");
  });

  it("survives a short loss of the connection and a busy answer while waiting", async () => {
    fakeServer({ [`GET ${JOB}`]: [offline, () => new Response("", { status: 502 }), () => failure("rate-limited", 429, { "Retry-After": "3" }), () => succeeded()] });
    const { finish, seen } = setup();
    expect((await finish()).output).toBeDefined();
    expect(seen).toContainEqual(expect.objectContaining({ message: { key: "core.job.reconnecting" } }));
  });

  it("gives up when the connection stays away as long as the server waits", async () => {
    fakeServer({ [`GET ${JOB}`]: [offline] });
    expect((await setup().finish()).error?.info.server).toBe("connection-lost");
  });

  it("explains a job that a restart ended", async () => {
    fakeServer({ [`GET ${JOB}`]: [() => running(), () => failure("job-not-found", 404)] });
    expect((await setup().finish()).error?.info).toMatchObject({ server: "job-not-found", retryable: true });
  });
});

describe("the result", () => {
  it("is asked for again when the request did not reach the server", async () => {
    const server = fakeServer({ [`GET ${JOB}/result`]: [offline, () => new Response("result")] });
    expect((await setup().finish()).output).toBeDefined();
    expect(server.count(`${JOB}/result`)).toBe(2);
  });

  it("needs a new job when the server had already sent it", async () => {
    fakeServer({ [`GET ${JOB}/result`]: [offline, () => failure("job-not-found", 404)] });
    expect((await setup().finish()).error?.info).toMatchObject({ server: "download-interrupted", retryable: true });
  });

  it("is refused when it is incomplete, and not downloaded twice", async () => {
    const server = fakeServer({ [`GET ${JOB}/result`]: [() => new Response("resu")] });
    expect((await setup().finish()).error?.info.server).toBe("download-interrupted");
    expect(server.count(`${JOB}/result`)).toBe(1);
  });
});

describe("cancelling", () => {
  it("stops an upload", async () => {
    fakeServer({});
    FakeUpload.answer = null;
    const { start, controller } = setup();
    const job = start();
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await expect(job).rejects.toMatchObject({ code: "cancelled" });
    expect(FakeUpload.sent[0].aborted).toBe(true);
  });

  const deletes = (server: ReturnType<typeof fakeServer>) => server.calls.filter(({ method }) => method === "DELETE");

  it("deletes a running job at once, once", async () => {
    const server = fakeServer({ [`GET ${JOB}`]: [() => running()] });
    const { start, controller } = setup();
    const job = start();
    await vi.advanceTimersByTimeAsync(3_000);
    controller.abort();
    expect(deletes(server)).toHaveLength(1);
    expect(deletes(server)[0].init).toMatchObject({ keepalive: true, headers: { Authorization: `Bearer ${TOKEN}` } });
    await expect(job).rejects.toMatchObject({ code: "cancelled" });
    expect(deletes(server)).toHaveLength(1);
  });

  it("deletes the job when the page is closed", async () => {
    const server = fakeServer({ [`GET ${JOB}`]: [() => running()] });
    const { start } = setup();
    void start().catch(() => {});
    await vi.advanceTimersByTimeAsync(3_000);
    window.dispatchEvent(new Event("pagehide"));
    expect(deletes(server)).toHaveLength(1);
  });

  it("deletes the job before Local-only Mode blocks the network", async () => {
    const server = fakeServer({ [`GET ${JOB}`]: [() => running()] });
    let deletedBefore = false;
    const policy = createPrivacyPolicy({
      confirmUpload: async () => true,
      enforce: () => { deletedBefore = deletes(server).length === 1; },
    });
    const transport = createServerTransport({ origin: ORIGIN, blocked: policy.blocked });
    const grant = await policy.requestUpload({ tool: operation.title, files: [file] });
    const job = transport.run(operation, file, grant, { signal: new AbortController().signal, progress: () => {} });
    job.catch(() => {});
    await vi.advanceTimersByTimeAsync(3_000);
    policy.setLocalOnly(true);
    expect(deletedBefore).toBe(true);
    await expect(job).rejects.toMatchObject({ code: "local-only" });
  });

  it("does not delete a job whose result has arrived", async () => {
    const server = fakeServer({});
    await setup().finish();
    window.dispatchEvent(new Event("pagehide"));
    expect(deletes(server)).toHaveLength(0);
  });
});
