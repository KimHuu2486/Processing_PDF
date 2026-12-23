import { describe, expect, it, vi } from "vitest";

import { JobError, toJobErrorInfo } from "./errors";

describe("toJobErrorInfo", () => {
  it("keeps the details of an error made by a second copy of this module", async () => {
    vi.resetModules();
    const copy = await import("./errors");
    expect(copy.JobError).not.toBe(JobError);
    const error = new copy.JobError("unsupported-file", { file: "a.webp" });
    expect(toJobErrorInfo(error)).toEqual(error.info);
  });

  it("keeps the structured fields of a JobError", () => {
    const error = new JobError("encrypted-pdf", { file: "a.pdf", diagnostic: "Encrypt dictionary" });
    expect(toJobErrorInfo(error)).toEqual({
      code: "encrypted-pdf",
      message: { key: "core.error.encrypted-pdf" },
      file: "a.pdf",
      retryable: false,
      diagnostic: "Encrypt dictionary",
    });
  });

  it("lets an operation explain an error in its own words", () => {
    const message = { key: "crop.error.pages", params: { pages: "3" } };
    expect(new JobError("invalid-input", { message }).info.message).toEqual(message);
  });

  it("recognises cancellation and exhausted memory", () => {
    expect(toJobErrorInfo(new DOMException("stop", "AbortError")).code).toBe("cancelled");
    expect(toJobErrorInfo(new RangeError("Array buffer allocation failed")).code).toBe("out-of-memory");
  });

  it("never exposes an unknown exception text as the message", () => {
    expect(toJobErrorInfo(new Error("secret detail"))).toEqual({
      code: "internal",
      message: { key: "core.error.internal" },
      retryable: true,
      diagnostic: "secret detail",
    });
  });
});
