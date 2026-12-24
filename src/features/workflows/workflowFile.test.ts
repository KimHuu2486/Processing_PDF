import { beforeEach, describe, expect, it, vi } from "vitest";

import { addWorkflows, readSaved, removeWorkflow, saveWorkflow } from "./savedWorkflows";
import { isBroken, misplaced, nextTools, newStep, type Workflow } from "./workflow";
import { allTools } from "../../platform/registry";
import { MAX_FILE_BYTES, plain, readWorkflowFile, writeEnvelope } from "./workflowFile";

const say = (key: string) => key;
const make = (name: string, ...tools: string[]): Workflow => ({
  id: null,
  name,
  steps: tools.map((tool) => newStep(tool, say, "vi")),
});
const read = (value: unknown) => readWorkflowFile(new Blob([typeof value === "string" ? value : JSON.stringify(value)]));
const envelope = (...workflows: unknown[]) => ({ format: "pdf-tools-workflows", version: 1, workflows });

describe("a workflow file", () => {
  it("brings back what was exported", async () => {
    const workflow = make("Nộp hồ sơ", "merge", "page-numbers", "compress");
    const [found] = (await read(writeEnvelope([plain(workflow)], 2))) as Workflow[];
    expect(plain(found)).toEqual(plain(workflow));
    expect(found.id).toBeNull();
  });

  it("says why it cannot be used", async () => {
    const good = plain(make("a", "compress"));
    const step = good.steps[0];
    expect(await read("{")).toBe("not-workflows");
    expect(await read("null")).toBe("not-workflows");
    expect(await read({ version: 1, workflows: [good] })).toBe("not-workflows");
    expect(await read({ ...envelope({ anything: true }), version: 2, more: 1 })).toBe("newer");
    expect(await readWorkflowFile(new Blob(["x".repeat(MAX_FILE_BYTES + 1)]))).toBe("too-large");
    for (const wrong of [
      { ...envelope(good), extra: 1 },
      { ...envelope(good), version: "1" },
      envelope(),
      envelope(good, { ...good, name: "" }),
      envelope({ ...good, name: "x".repeat(81) }),
      envelope({ ...good, steps: [] }),
      envelope({ ...good, steps: Array(21).fill(step) }),
      envelope({ ...good, script: "x" }),
      envelope({ ...good, steps: [{ ...step, tool: "organize" }] }),
      envelope({ ...good, steps: [{ ...step, tool: "__proto__" }] }),
      envelope({ ...good, steps: [{ ...step, password: "x" }] }),
      envelope({ ...good, steps: [{ tool: "protect", settings: { open: "x" } }] }),
      envelope({ ...good, steps: [{ ...step, settings: { ...step.settings, level: "extreme" } }] }),
    ]) {
      expect(await read(wrong), JSON.stringify(wrong)).toBe("damaged");
    }
  });
});

describe("saved workflows", () => {
  beforeEach(() => localStorage.clear());
  const names = () => readSaved().workflows.map(({ name }) => name);

  it("are added, replaced and removed", () => {
    const saved = saveWorkflow(make("a", "compress"))!;
    expect(saveWorkflow({ ...saved, name: "b" })?.id).toBe(saved.id);
    expect(addWorkflows([make("c", "merge")])).toBe(true);
    expect(names()).toEqual(["b", "c"]);
    removeWorkflow(saved.id);
    expect(names()).toEqual(["c"]);
    expect(localStorage.getItem("pdf-tools.workflows")).not.toContain(saved.id);
  });

  it("keep entries that cannot be read, and never overwrite a later version", () => {
    const strange = { name: "x", steps: [{ tool: "future-tool", settings: {} }] };
    localStorage.setItem("pdf-tools.workflows", writeEnvelope([strange]));
    expect(readSaved()).toMatchObject({ workflows: [], unreadable: [strange] });
    saveWorkflow(make("a", "compress"));
    expect(localStorage.getItem("pdf-tools.workflows")).toContain("future-tool");

    const later = JSON.stringify({ format: "pdf-tools-workflows", version: 2 });
    localStorage.setItem("pdf-tools.workflows", later);
    expect(readSaved().isLocked).toBe(true);
    expect(saveWorkflow(make("a", "compress"))).toBeNull();
    expect(localStorage.getItem("pdf-tools.workflows")).toBe(later);
  });

  it("keep their ids when another tab saves something", () => {
    const [first, twin] = [saveWorkflow(make("a", "compress"))!, saveWorkflow(make("a", "compress"))!];
    const { workflows } = readSaved();
    localStorage.setItem("pdf-tools.workflows", writeEnvelope([...workflows, make("b", "merge")].map(plain)));
    expect(readSaved().workflows.map(({ id }) => id).slice(0, 2)).toEqual([first.id, twin.id]);
    expect(saveWorkflow({ ...first, name: "c" })?.id).toBe(first.id);
    expect(names()).toEqual(["c", "a", "b"]);
  });

  it("say so when the browser refuses", () => {
    const refuse = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(saveWorkflow(make("a", "compress"))).toBeNull();
    refuse.mockRestore();
    expect(names()).toEqual([]);
  });
});

describe("the order of steps", () => {
  const ids = (...tools: string[]) => nextTools(make("a", ...tools).steps, allTools).map(({ id }) => id);

  it("offers only tools that take what the last step makes", () => {
    expect(ids()).toEqual(expect.arrayContaining(["merge", "images-to-pdf", "word-to-pdf", "compress"]));
    expect(ids("merge")).toContain("page-numbers");
    expect(ids("merge")).not.toContain("word-to-pdf");
    expect(ids("merge")).not.toContain("organize");
    expect(ids("pdf-to-powerpoint")).toEqual(["powerpoint-to-pdf"]);
    expect(ids("pdf-to-images")).toEqual(["images-to-pdf"]);
  });

  it("puts unlocking first and a new password last", () => {
    expect(ids()).toEqual(expect.arrayContaining(["unlock", "protect", "flatten"]));
    expect(ids("unlock")).toContain("flatten");
    expect(ids("merge")).not.toContain("unlock");
    expect(ids("merge", "protect")).toEqual([]);
    const { steps } = make("a", "protect", "compress", "unlock");
    expect(steps.map((_, index) => misplaced(steps, index))).toEqual(["last", undefined, "first"]);
  });

  it("notices a step that no longer fits", () => {
    const { steps } = make("a", "compress", "pdf-to-text", "watermark");
    expect(steps.map((_, index) => isBroken(steps, index))).toEqual([false, false, true]);
  });
});
