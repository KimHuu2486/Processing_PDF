import { beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import { serverError } from "../../platform/serverErrors";
import { createBatch, type BatchContext, type BatchOutput, type BatchPlan } from "./batch";

type Item = { id: string; name: string };
const items: Item[] = ["a", "b", "c"].map((id) => ({ id, name: `${id}.pdf` }));
const output = (name: string): BatchOutput => ({
  files: [{ name, mimeType: "application/pdf", blob: new Blob([name]) }],
});

const revoke = vi.fn();
beforeEach(() => {
  revoke.mockReset();
  let count = 0;
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => `blob:${(count += 1)}`, revokeObjectURL: revoke }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

function setup(run: BatchPlan<Item>["run"], requestPermit?: BatchPlan<Item>["requestPermit"]) {
  const batch = createBatch<Item>();
  const statuses = () => batch.getState().rows.map(({ status }) => status);
  batch.start({ items, run, requestPermit });
  return { batch, statuses };
}
/** Never ends unless it is cancelled. */
const hang = ({ signal }: BatchContext) =>
  new Promise<BatchOutput>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

describe("createBatch", () => {
  it("handles one file at a time, in order", async () => {
    let active = 0;
    let most = 0;
    const order: string[] = [];
    const { batch, statuses } = setup(async ({ id, name }) => {
      active += 1;
      most = Math.max(most, active);
      order.push(id);
      await settle();
      active -= 1;
      return output(name);
    });
    expect(statuses()).toEqual(["working", "waiting", "waiting"]);
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect([most, order]).toEqual([1, ["a", "b", "c"]]);
    expect(statuses()).toEqual(["done", "done", "done"]);
  });

  it("goes on after a file that fails, and does only that one again", async () => {
    let isBroken = true;
    const run = vi.fn(async ({ id, name }: Item) => {
      if (id === "b" && isBroken) throw new JobError("corrupt-pdf");
      return output(name);
    });
    const { batch, statuses } = setup(run);
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(statuses()).toEqual(["done", "failed", "done"]);
    expect(batch.getState().rows[1].error?.code).toBe("corrupt-pdf");
    const kept = batch.getState().rows[0].files[0].url;
    isBroken = false;
    batch.retry();
    await vi.waitFor(() => expect(statuses()).toEqual(["done", "done", "done"]));
    expect(run).toHaveBeenCalledTimes(4);
    expect(batch.getState().rows[0].files[0].url).toBe(kept);
    expect(revoke).not.toHaveBeenCalled();
  });

  it("cancels one file without touching the others", async () => {
    const { batch, statuses } = setup(({ id, name }, context) => (id === "a" ? hang(context) : Promise.resolve(output(name))));
    batch.cancelOne("c");
    batch.cancelOne("a");
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(statuses()).toEqual(["stopped", "done", "stopped"]);
  });

  it("keeps finished results when the rest is cancelled", async () => {
    const { batch, statuses } = setup(({ id, name }, context) => (id === "b" ? hang(context) : Promise.resolve(output(name))));
    await vi.waitFor(() => expect(statuses()).toEqual(["done", "working", "waiting"]));
    batch.cancel();
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(statuses()).toEqual(["done", "stopped", "stopped"]);
  });

  it("goes back to the start when it is cancelled before anything is finished", async () => {
    const { batch } = setup((_, context) => hang(context));
    batch.cancel();
    await vi.waitFor(() => expect(batch.getState()).toEqual({ status: "idle", rows: [], error: null }));
  });

  it("gives files with the same name different names", async () => {
    const { batch } = setup(async () => output("same.pdf"));
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(batch.getState().rows.map(({ files }) => files[0].name)).toEqual(["same.pdf", "same (2).pdf", "same (3).pdf"]);
  });

  it("asks once for the whole run, and does nothing when the user refuses", async () => {
    const permit = { grant: vi.fn(), extend: vi.fn() };
    const ask = vi.fn(async () => permit);
    const run = vi.fn(async ({ name }: Item, context: BatchContext) => {
      expect(context.permit).toBe(permit);
      return output(name);
    });
    const { batch } = setup(run, ask);
    expect(batch.getState().status).toBe("asking");
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(ask).toHaveBeenCalledOnce();

    const refused = setup(run, async () => {
      throw new JobError("cancelled");
    });
    await vi.waitFor(() => expect(refused.batch.getState().status).toBe("idle"));
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("says why nothing could start", async () => {
    const { batch } = setup(async () => output("x"), async () => {
      throw serverError("offline");
    });
    await vi.waitFor(() => expect(batch.getState().error?.server).toBe("offline"));
    expect(batch.getState().status).toBe("idle");
  });

  it("does not try the other files when the server is gone", async () => {
    const run = vi.fn(async () => {
      throw serverError("unreachable");
    });
    const { batch, statuses } = setup(run);
    await vi.waitFor(() => expect(batch.getState().status).toBe("finished"));
    expect(statuses()).toEqual(["failed", "failed", "failed"]);
    expect(run).toHaveBeenCalledOnce();
  });

  it("frees the results and forgets a running file on reset", async () => {
    const { batch, statuses } = setup(({ id, name }, context) => (id === "b" ? hang(context) : Promise.resolve(output(name))));
    await vi.waitFor(() => expect(statuses()[1]).toBe("working"));
    batch.reset();
    await settle();
    expect(batch.getState().status).toBe("idle");
    expect(revoke).toHaveBeenCalledOnce();
  });
});
