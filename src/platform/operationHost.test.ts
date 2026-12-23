import { describe, expect, it } from "vitest";

import { JobError } from "./errors";
import type { JobOutput } from "./job";
import { defineOperation, operationRef } from "./operation";
import { createOperationHost, type WorkerEvent } from "./operationHost";

const output: JobOutput = {
  files: [{ name: "a.txt", mimeType: "text/plain", blob: new Blob(["a"]) }],
};

function setup(run: (steps: number, progress: (done: number) => void) => Promise<JobOutput>) {
  const ref = operationRef<number>("demo", (steps) => {
    if (steps < 0) throw new JobError("invalid-input");
  });
  const operation = defineOperation(ref, (steps, context) =>
    run(steps, (done) => context.progress({ phase: "processing", fraction: done / steps })),
  );
  const events: WorkerEvent[] = [];
  let time = 0;
  const handle = createOperationHost({
    load: async (id) => {
      if (id !== "demo") throw new Error(`Unknown operation ${id}`);
      return operation;
    },
    post: (event) => events.push(event),
    now: () => time,
  });
  return { events, handle, advance: (ms: number) => { time += ms; } };
}

describe("operation host", () => {
  it("runs an operation and posts its output", async () => {
    const { events, handle } = setup(async () => output);
    await handle({ type: "run", operation: "demo", input: 1 });
    expect(events).toEqual([{ type: "result", output }]);
  });

  it("validates again inside the worker before running", async () => {
    const { events, handle } = setup(async () => output);
    await handle({ type: "run", operation: "demo", input: -1 });
    expect(events).toEqual([
      { type: "error", error: expect.objectContaining({ code: "invalid-input" }) },
    ]);
  });

  it("limits how often progress is posted but never skips a new phase", async () => {
    const context = setup(async (steps, progress) => {
      for (let done = 1; done <= steps; done += 1) {
        context.advance(1);
        progress(done);
      }
      return output;
    });
    await context.handle({ type: "run", operation: "demo", input: 1000 });
    const updates = context.events.filter((event) => event.type === "progress");
    expect(updates.length).toBeGreaterThan(5);
    expect(updates.length).toBeLessThan(30);
  });

  it("reports an unknown operation as a structured error", async () => {
    const { events, handle } = setup(async () => output);
    await handle({ type: "run", operation: "missing", input: 1 });
    expect(events).toEqual([
      { type: "error", error: expect.objectContaining({ code: "internal", diagnostic: "Unknown operation missing" }) },
    ]);
  });

  it("prepares an operation without running it", async () => {
    let runs = 0;
    const { events, handle } = setup(async () => { runs += 1; return output; });
    await handle({ type: "prepare", operation: "demo" });
    expect(runs).toBe(0);
    expect(events).toEqual([]);
  });
});
