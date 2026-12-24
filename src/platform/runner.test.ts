import { describe, expect, it, vi } from "vitest";

import { JobError } from "./errors";
import type { InputFile, JobOutput, Progress } from "./job";
import { operationRef } from "./operation";
import type { WorkerEvent, WorkerRequest } from "./operationHost";
import { createJobRunner, type Execution, type WorkerLike } from "./runner";
import type { ServerOperation } from "./server";

class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerEvent>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  requests: WorkerRequest[] = [];
  terminated = false;
  postMessage(request: WorkerRequest) { this.requests.push(request); }
  terminate() { this.terminated = true; }
  emit(event: WorkerEvent) { this.onmessage?.({ data: event } as MessageEvent<WorkerEvent>); }
  get runs() { return this.requests.filter((request) => request.type === "run"); }
}

const output = (name: string): JobOutput => ({
  files: [{ name, mimeType: "application/pdf", blob: new Blob([name]) }],
});
const demo = operationRef<{ name: string }>("demo", (input) => {
  if (!input.name) throw new JobError("invalid-input");
});
const local: Execution<{ name: string }> = { kind: "local", local: demo };
const serverOperation: ServerOperation<{ name: string }> = {
  tool: "test-only",
  title: { vi: "Thử", en: "Test" },
  toRequest: (input) => ({ file: { id: "1", name: input.name, blob: new Blob(["x"]) }, password: "x" }),
  toOutput: ({ blob }, input) => ({ files: [{ name: input.name, mimeType: blob.type, blob }] }),
};

function setup({ concurrency = 1, localOnly = false, isConfigured = true } = {}) {
  const workers: FakeWorker[] = [];
  const requestUpload = vi.fn(async (request: { files: readonly InputFile[] }) => {
    void request;
    return {} as never;
  });
  const permit = { grant: vi.fn(() => ({}) as never), extend: vi.fn() };
  const requestPermit = vi.fn(async () => permit);
  const runOnServer = vi.fn(async (...context: unknown[]) => {
    void context;
    return output("server.pdf");
  });
  const checkConnection = vi.fn();
  const runner = createJobRunner({
    createWorker: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    policy: { localOnly, blocked: new AbortController().signal, requestUpload, requestPermit, setLocalOnly: () => "applied" },
    transport: { isConfigured, checkConnection, prewarm: () => () => {}, run: runOnServer as never },
    concurrency,
  });
  return { runner, workers, requestUpload, requestPermit, permit, runOnServer, checkConnection };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("local jobs", () => {
  it("resolves with the output of the worker", async () => {
    const { runner, workers } = setup();
    const job = runner.start(local, { name: "a" });
    await settle();
    expect(workers[0].runs).toEqual([{ type: "run", operation: "demo", input: { name: "a" } }]);
    workers[0].emit({ type: "result", output: output("a.pdf") });
    await expect(job.result).resolves.toMatchObject({ files: [{ name: "a.pdf" }] });
  });

  it("rejects invalid input without starting a worker", async () => {
    const { runner, workers } = setup();
    await expect(runner.start(local, { name: "" }).result).rejects.toMatchObject({ code: "invalid-input" });
    expect(workers).toHaveLength(0);
  });

  it("queues a second job and starts it when the first one finishes", async () => {
    const { runner, workers } = setup();
    const seen: Progress[] = [];
    const first = runner.start(local, { name: "a" });
    const second = runner.start(local, { name: "b" }, { onProgress: (progress) => seen.push(progress) });
    await settle();
    expect(workers.flatMap((worker) => worker.runs)).toHaveLength(1);
    expect(seen.map((progress) => progress.phase)).toEqual(["queued"]);
    workers[0].emit({ type: "result", output: output("a.pdf") });
    await first.result;
    await settle();
    expect(workers.flatMap((worker) => worker.runs)).toHaveLength(2);
    workers.at(-1)!.emit({ type: "result", output: output("b.pdf") });
    await expect(second.result).resolves.toMatchObject({ files: [{ name: "b.pdf" }] });
  });

  it("cancels only the job it was asked to cancel", async () => {
    const { runner, workers } = setup({ concurrency: 2 });
    const first = runner.start(local, { name: "a" });
    const second = runner.start(local, { name: "b" });
    await settle();
    first.cancel();
    await expect(first.result).rejects.toMatchObject({ code: "cancelled" });
    expect(workers[0].terminated).toBe(true);
    expect(workers[1].terminated).toBe(false);
    workers[1].emit({ type: "result", output: output("b.pdf") });
    await expect(second.result).resolves.toBeDefined();
  });

  it("cancels a queued job without disturbing the running one", async () => {
    const { runner, workers } = setup();
    const first = runner.start(local, { name: "a" });
    const second = runner.start(local, { name: "b" });
    await settle();
    second.cancel();
    await expect(second.result).rejects.toMatchObject({ code: "cancelled" });
    expect(workers[0].terminated).toBe(false);
    workers[0].emit({ type: "result", output: output("a.pdf") });
    await expect(first.result).resolves.toBeDefined();
    await settle();
    expect(workers.flatMap((worker) => worker.runs)).toHaveLength(1);
  });

  it("ignores cancel after the job finished", async () => {
    const { runner, workers } = setup();
    const first = runner.start(local, { name: "a" });
    await settle();
    workers[0].emit({ type: "result", output: output("a.pdf") });
    await first.result;
    const second = runner.start(local, { name: "b" });
    await settle();
    first.cancel();
    const running = workers.find((worker) => worker.runs.length > 0 && !worker.terminated)!;
    running.emit({ type: "result", output: output("b.pdf") });
    await expect(second.result).resolves.toBeDefined();
  });

  it("turns a crashed worker into an error and still runs the next job", async () => {
    const { runner, workers } = setup();
    const first = runner.start(local, { name: "a" });
    await settle();
    workers[0].onerror?.({ message: "boom" } as ErrorEvent);
    await expect(first.result).rejects.toMatchObject({
      code: "internal",
      info: { diagnostic: "boom", message: { key: "core.error.worker" } },
    });
    expect(workers[0].terminated).toBe(true);
    runner.start(local, { name: "b" }).result.catch(() => {});
    await settle();
    expect(workers[1].runs).toHaveLength(1);
  });

  it("rebuilds structured errors posted by the worker", async () => {
    const { runner, workers } = setup();
    const job = runner.start(local, { name: "a" });
    await settle();
    workers[0].emit({
      type: "error",
      error: { code: "corrupt-pdf", message: { key: "core.error.corrupt-pdf" }, file: "a.pdf", retryable: false },
    });
    await expect(job.result).rejects.toMatchObject({ code: "corrupt-pdf", info: { file: "a.pdf" } });
  });

  it("forwards progress only while the job is running", async () => {
    const { runner, workers } = setup();
    const seen: Progress[] = [];
    const job = runner.start(local, { name: "a" }, { onProgress: (progress) => seen.push(progress) });
    await settle();
    workers[0].emit({ type: "progress", progress: { phase: "processing", fraction: 0.5 } });
    job.cancel();
    workers[0].emit({ type: "progress", progress: { phase: "processing", fraction: 0.9 } });
    await job.result.catch(() => {});
    expect(seen).toEqual([{ phase: "processing", fraction: 0.5 }]);
  });
});

describe("preparing an operation", () => {
  it("loads the operation ahead of time and uses that worker for the job", async () => {
    const { runner, workers } = setup();
    runner.prepare(demo);
    expect(workers[0].requests).toEqual([{ type: "prepare", operation: "demo" }]);
    runner.start(local, { name: "a" }).result.catch(() => {});
    await settle();
    expect(workers).toHaveLength(1);
    expect(workers[0].runs).toHaveLength(1);
  });

  it("keeps a prepared worker for the next run and after a cancel", async () => {
    const { runner, workers } = setup();
    runner.prepare(demo);
    const first = runner.start(local, { name: "a" });
    await settle();
    workers[0].emit({ type: "result", output: output("a.pdf") });
    await first.result;
    const second = runner.start(local, { name: "b" });
    await settle();
    expect(workers).toHaveLength(1);
    second.cancel();
    await second.result.catch(() => {});
    expect(workers[0].terminated).toBe(true);
    expect(workers[1].requests).toEqual([{ type: "prepare", operation: "demo" }]);
  });

  it("terminates the idle worker when the tool closes", async () => {
    const { runner, workers } = setup();
    const release = runner.prepare(demo);
    release();
    expect(workers[0].terminated).toBe(true);
  });

  it("replaces a worker that failed to load", async () => {
    const { runner, workers } = setup();
    runner.prepare(demo);
    workers[0].onerror?.({ message: "offline" } as ErrorEvent);
    expect(workers[0].terminated).toBe(true);
    runner.start(local, { name: "a" }).result.catch(() => {});
    await settle();
    expect(workers[1].runs).toHaveLength(1);
  });
});

describe("server and hybrid jobs", () => {
  const server: Execution<{ name: string }> = { kind: "server", server: serverOperation };
  const hybrid: Execution<{ name: string }> = {
    kind: "hybrid", local: demo, server: serverOperation, prefer: () => "server",
  };

  it("asks for an upload grant and passes it to the transport", async () => {
    const { runner, workers, requestUpload, runOnServer } = setup();
    await expect(runner.start(server, { name: "a.pdf" }).result).resolves.toMatchObject({
      files: [{ name: "server.pdf" }],
    });
    expect(requestUpload).toHaveBeenCalledWith({
      tool: serverOperation.title,
      files: [expect.objectContaining({ name: "a.pdf" })],
      hasPassword: true,
      signal: expect.any(AbortSignal),
    });
    expect(runOnServer).toHaveBeenCalledOnce();
    expect(workers).toHaveLength(0);
  });

  it("asks nothing more for a job that has a permit, and lets it wait for its turn", async () => {
    const { runner, requestUpload, permit, runOnServer } = setup();
    await runner.start(server, { name: "a.pdf" }, { permit }).result;
    expect(requestUpload).not.toHaveBeenCalled();
    expect(permit.grant).toHaveBeenCalledWith([expect.objectContaining({ name: "a.pdf" })]);
    expect(runOnServer.mock.calls[0].at(-1)).toMatchObject({ isPatient: true });
  });

  it("asks for a permit only when the server can be used", async () => {
    const request = { tool: serverOperation.title, files: [] };
    const ready = setup();
    await expect(ready.runner.requestPermit(request)).resolves.toBe(ready.permit);
    const blocked = setup({ localOnly: true });
    await expect(blocked.runner.requestPermit(request)).rejects.toMatchObject({ code: "local-only" });
    expect(blocked.requestPermit).not.toHaveBeenCalled();
  });

  it("knows which jobs upload their file", () => {
    const { runner } = setup();
    expect([local, server, hybrid].map((execution) => runner.willUpload(execution, { name: "a" }))).toEqual([false, true, true]);
    expect(setup({ localOnly: true }).runner.willUpload(hybrid, { name: "a" })).toBe(false);
  });

  it("refuses server jobs in Local-only Mode without asking or sending", async () => {
    const { runner, requestUpload, runOnServer } = setup({ localOnly: true });
    await expect(runner.start(server, { name: "a.pdf" }).result).rejects.toMatchObject({ code: "local-only" });
    expect(requestUpload).not.toHaveBeenCalled();
    expect(runOnServer).not.toHaveBeenCalled();
  });

  it("forces hybrid jobs to run locally in Local-only Mode", async () => {
    const { runner, workers, runOnServer } = setup({ localOnly: true });
    runner.start(hybrid, { name: "a.pdf" }).result.catch(() => {});
    await settle();
    expect(workers[0].runs).toHaveLength(1);
    expect(runOnServer).not.toHaveBeenCalled();
  });

  it("does not ask when the server cannot be used now", async () => {
    const { runner, checkConnection, requestUpload } = setup();
    checkConnection.mockImplementation(() => { throw new JobError("server-unavailable"); });
    await expect(runner.start(server, { name: "a.pdf" }).result).rejects.toMatchObject({ code: "server-unavailable" });
    expect(requestUpload).not.toHaveBeenCalled();
  });

  it("runs hybrid jobs locally in a build without a server", async () => {
    const { runner, workers, runOnServer } = setup({ isConfigured: false });
    runner.start(hybrid, { name: "a.pdf" }).result.catch(() => {});
    await settle();
    expect(workers[0].runs).toHaveLength(1);
    expect(runOnServer).not.toHaveBeenCalled();
  });

  it("follows the preference of a hybrid job otherwise", async () => {
    const { runner, runOnServer } = setup();
    await runner.start(hybrid, { name: "a.pdf" }).result;
    expect(runOnServer).toHaveBeenCalledOnce();
  });

  it("does not let a slow server job hold up local work", async () => {
    const { runner, workers, runOnServer } = setup();
    runOnServer.mockReturnValue(new Promise(() => {}));
    runner.start(server, { name: "a.pdf" }).result.catch(() => {});
    runner.start(local, { name: "b" }).result.catch(() => {});
    await settle();
    expect(workers[0].runs).toHaveLength(1);
  });
});
