import { vi } from "vitest";

import type { JobOutput } from "../platform/job";

/** Stands in for `platform/instance` in tests of tools that read a document when it opens. */
export function readingRunner(read: () => Promise<JobOutput>) {
  return {
    privacyPolicy: { localOnly: false },
    jobRunner: { prepare: () => () => {}, start: vi.fn(() => ({ cancel: vi.fn(), result: read() })) },
  };
}

/** The output of an operation that returns data. jsdom's Blob has no text(). */
export function dataOf(data: unknown): JobOutput {
  const blob = new Blob([]);
  Object.defineProperty(blob, "text", { value: async () => JSON.stringify(data) });
  return { files: [{ name: "data.json", mimeType: "application/json", blob }] };
}
