import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "./errors";
import type { JobOutput, Progress } from "./job";
import { operationRef } from "./operation";
import type { Execution } from "./runner";
import { useJob } from "./useJob";

const runner = vi.hoisted(() => ({ start: vi.fn(), prepare: vi.fn(), release: vi.fn() }));
vi.mock("./instance", () => ({ jobRunner: { start: runner.start, prepare: runner.prepare } }));

const execution: Execution<string> = { kind: "local", local: operationRef("demo", () => {}) };
const output: JobOutput = {
  files: [
    { name: "a.pdf", mimeType: "application/pdf", blob: new Blob(["aa"]) },
    { name: "b.pdf", mimeType: "application/pdf", blob: new Blob(["b"]) },
  ],
  warnings: [{ key: "demo.warning" }],
};

function deferred() {
  let resolve!: (output: JobOutput) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<JobOutput>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function startsJob() {
  const job = deferred();
  job.promise.catch(() => {});
  const cancel = vi.fn();
  let report!: (progress: Progress) => void;
  runner.start.mockImplementation((_execution, _input, options) => {
    report = options.onProgress;
    return { result: job.promise, cancel };
  });
  return { job, cancel, report: (progress: Progress) => report(progress) };
}

beforeEach(() => {
  vi.clearAllMocks();
  runner.prepare.mockReturnValue(runner.release);
  let next = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${(next += 1)}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("useJob", () => {
  it("prepares the operation while the tool is open", () => {
    const { unmount } = renderHook(() => useJob(execution));
    expect(runner.prepare).toHaveBeenCalledWith(execution.kind === "local" && execution.local);
    unmount();
    expect(runner.release).toHaveBeenCalledOnce();
  });

  it("exposes progress, then every output file with its own URL", async () => {
    const started = startsJob();
    const { result } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    expect(result.current.status).toBe("processing");
    act(() => started.report({ phase: "processing", fraction: 0.5 }));
    expect(result.current.progress).toEqual({ phase: "processing", fraction: 0.5 });
    await act(async () => started.job.resolve(output));
    expect(result.current.status).toBe("done");
    expect(result.current.files).toEqual([
      { name: "a.pdf", mimeType: "application/pdf", size: 2, url: "blob:1", blob: output.files[0].blob },
      { name: "b.pdf", mimeType: "application/pdf", size: 1, url: "blob:2", blob: output.files[1].blob },
    ]);
    expect(result.current.warnings).toEqual([{ key: "demo.warning" }]);
  });

  it("shows that a job is queued even when that is reported at once", () => {
    const queued: Progress = { phase: "queued", fraction: null };
    runner.start.mockImplementation((_execution, _input, options) => {
      options.onProgress(queued);
      return { result: new Promise(() => {}), cancel: () => {} };
    });
    const { result } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    expect(result.current.progress).toEqual(queued);
  });

  it("ignores a second run while one is active", () => {
    startsJob();
    const { result } = renderHook(() => useJob(execution));
    act(() => {
      result.current.run("one");
      result.current.run("two");
    });
    expect(runner.start).toHaveBeenCalledOnce();
  });

  it("returns to idle on cancel and ignores what the job does afterwards", async () => {
    const started = startsJob();
    const { result } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    act(() => result.current.cancel());
    expect(started.cancel).toHaveBeenCalledOnce();
    await act(async () => started.job.reject(new JobError("cancelled")));
    expect(result.current.status).toBe("idle");
    expect(result.current.error).toBeNull();
  });

  it("keeps the structured error so it can be translated later", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const started = startsJob();
    const { result } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    await act(async () => started.job.reject(new JobError("corrupt-pdf", { file: "a.pdf", diagnostic: "xref" })));
    expect(result.current.status).toBe("error");
    expect(result.current.error).toMatchObject({ code: "corrupt-pdf", file: "a.pdf" });
    expect(log).toHaveBeenCalledOnce();
    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it("revokes result URLs on reset", async () => {
    const started = startsJob();
    const { result } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    await act(async () => started.job.resolve(output));
    act(() => result.current.reset());
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(result.current.files).toEqual([]);
  });

  it("cancels on unmount and creates no URL for a late result", async () => {
    const started = startsJob();
    const { result, unmount } = renderHook(() => useJob(execution));
    act(() => result.current.run("input"));
    unmount();
    started.job.resolve(output);
    await started.job.promise;
    expect(started.cancel).toHaveBeenCalledOnce();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
