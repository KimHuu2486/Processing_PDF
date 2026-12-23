import { useEffect } from "react";

import { jobRunner } from "../../platform/instance";
import type { Execution } from "../../platform/runner";

/**
 * Loads every operation that a tool can switch to, so that switching still works after the
 * connection is lost. `useJob` prepares only the current one. `executions` must be a stable object.
 */
export function usePreparedOperations<I>(executions: Readonly<Record<string, Execution<I>>>): void {
  useEffect(() => {
    const releases = Object.values(executions).map((execution) =>
      execution.kind === "server" ? undefined : jobRunner.prepare(execution.local),
    );
    return () => releases.forEach((release) => release?.());
  }, [executions]);
}
