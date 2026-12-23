import { vi } from "vitest";

import type { JobView } from "../platform/useJob";

/** What `useJob` returns before a job starts, with observable actions. */
export function idleJob(overrides: Partial<JobView> = {}) {
  return {
    status: "idle" as const,
    progress: null,
    error: null,
    files: [],
    title: null,
    notes: [],
    warnings: [],
    run: vi.fn(),
    reset: vi.fn(),
    cancel: vi.fn(),
    dismissError: vi.fn(),
    ...overrides,
  };
}
