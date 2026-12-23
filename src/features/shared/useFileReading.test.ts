import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import type { JobOutput } from "../../platform/job";
import { useFileReading } from "./useFileReading";

const runner = vi.hoisted(() => ({ start: vi.fn(), prepare: vi.fn(() => () => {}) }));
vi.mock("../../platform/instance", () => ({ jobRunner: runner }));

const operation = { id: "read", validate: () => {} };
const parse = ({ files }: JobOutput) => files[0].name;
const output = (name: string): JobOutput => ({ files: [{ name, mimeType: "", blob: new Blob() }] });

describe("useFileReading", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads each file and forgets the reading of the one before", async () => {
    const cancel = vi.fn();
    let finishFirst: (output: JobOutput) => void = () => {};
    runner.start
      .mockReturnValueOnce({ cancel, result: new Promise<JobOutput>((resolve) => { finishFirst = resolve; }) })
      .mockReturnValueOnce({ cancel, result: Promise.resolve(output("second")) });
    const files = [new File(["1"], "1.pdf"), new File(["2"], "2.pdf")];
    const { result, rerender } = renderHook(({ file }) => useFileReading(operation, file, parse), {
      initialProps: { file: files[0] as File | null },
    });
    expect(result.current).toEqual({ data: null, error: null, isReading: true });
    rerender({ file: files[1] });
    expect(cancel).toHaveBeenCalledOnce();
    finishFirst(output("first"));
    await waitFor(() => expect(result.current.data).toBe("second"));
    rerender({ file: null });
    expect(result.current).toEqual({ data: null, error: null, isReading: false });
  });

  it("returns the error of a file that cannot be read", async () => {
    runner.start.mockReturnValueOnce({ cancel: vi.fn(), result: Promise.reject(new JobError("corrupt-pdf")) });
    const file = new File(["1"], "1.pdf");
    const { result } = renderHook(() => useFileReading(operation, file, parse));
    await waitFor(() => expect(result.current.error?.code).toBe("corrupt-pdf"));
    expect(result.current.isReading).toBe(false);
  });
});
