import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { operationRef } from "../../platform/operation";
import type { Execution } from "../../platform/runner";
import { usePreparedOperations } from "./usePreparedOperations";

const { prepared } = vi.hoisted(() => ({ prepared: new Set<string>() }));
vi.mock("../../platform/instance", () => ({
  jobRunner: {
    prepare({ id }: { id: string }) {
      prepared.add(id);
      return () => prepared.delete(id);
    },
  },
}));

it("keeps every operation loaded while the tool is open", () => {
  const local = (id: string): Execution<object> => ({ kind: "local", local: operationRef<object>(id, () => {}) });
  const executions = { a: local("first"), b: local("second") };
  const { unmount } = renderHook(() => usePreparedOperations(executions));
  expect([...prepared]).toEqual(["first", "second"]);
  unmount();
  expect(prepared.size).toBe(0);
});
