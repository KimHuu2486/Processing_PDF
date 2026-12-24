import { beforeEach, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import type { InputFile, JobOutput } from "../../platform/job";
import type { Execution, JobOptions } from "../../platform/runner";
import { StepError } from "../shared/batch";
import { runWorkflow } from "./runWorkflow";
import { newStep } from "./workflow";

type Input = { file?: InputFile; files?: readonly InputFile[]; outputName?: string; password?: string };
const runner = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../platform/instance", async (original) => ({ ...(await original<object>()), jobRunner: runner }));
vi.mock("../shared/pdfMetadata", () => ({
  readPdfMetadata: async (file: File) => ({ pageCount: 2, encrypted: file.name.startsWith("khoa") }),
}));

const pdf = (name: string) => ({ file: new File([name], name, { type: "application/pdf" }) });
const steps = (...tools: string[]) => tools.map((tool) => newStep(tool, (key) => key, "vi"));
const context = () => ({ signal: new AbortController().signal, progress: vi.fn(), permit: undefined });
const idOf = (execution: Execution<Input>) => (execution.kind === "server" ? String(execution.server.tool) : execution.local.id);
const calls = () =>
  runner.start.mock.calls.map(([execution, input]) => [
    idOf(execution),
    ...(input.files ?? [input.file]).map((file: InputFile) => file.name),
  ]);

let work: (id: string, input: Input) => JobOutput;
const made = (...names: string[]): JobOutput => ({
  files: names.map((name) => ({ name, mimeType: "application/pdf", blob: new Blob([name]) })),
});

beforeEach(() => {
  vi.clearAllMocks();
  work = (_, { outputName }) => made(outputName!);
  runner.start.mockImplementation((execution: Execution<Input>, input: Input, options: JobOptions) => {
    options.onProgress?.({ phase: "processing", fraction: 0.5 });
    return { result: (async () => work(idOf(execution), input))(), cancel: () => {} };
  });
});

it("hands the result of each step to the next one", async () => {
  const running = context();
  const output = await runWorkflow(steps("page-numbers", "compress"), [pdf("a.pdf")], "vi", running);
  expect(calls()).toEqual([["number-pages", "a.pdf"], ["compress", "a.pdf"]]);
  expect(output.files.map(({ name }) => name)).toEqual(["a_processed.pdf"]);
  expect(running.progress.mock.calls.map(([{ fraction }]) => fraction)).toEqual([0.25, 0.75]);
});

it("hands on every file that a step makes, and gives a joining step all of them", async () => {
  work = (id, { outputName }) => (id === "split-files" ? made("a_1.pdf", "a_2.pdf") : made(outputName!));
  await runWorkflow(steps("split", "compress", "merge"), [pdf("a.pdf"), pdf("b.pdf")], "vi", context());
  expect(calls()).toEqual([
    ["split-files", "a.pdf"],
    ["split-files", "b.pdf"],
    ...Array(2).fill([["compress", "a_1.pdf"], ["compress", "a_2.pdf"]]).flat(),
    ["merge", "a_1.pdf", "a_2.pdf", "a_1.pdf", "a_2.pdf"],
  ]);
});

it("names the step of every remark and of an error", async () => {
  work = (id, { outputName }) => ({ ...made(outputName!), warnings: [{ key: `${id}.lost` }] });
  const output = await runWorkflow(steps("page-numbers", "watermark"), [pdf("a.pdf")], "vi", context());
  expect(output.warnings?.map(({ step }) => step?.en)).toEqual(["Page numbers, header and footer", "Watermark and background"]);

  work = (id, { outputName }) => {
    if (id === "watermark") throw new JobError("corrupt-pdf");
    return made(outputName!);
  };
  const failing = runWorkflow(steps("page-numbers", "watermark"), [pdf("a.pdf")], "vi", context());
  await expect(failing).rejects.toBeInstanceOf(StepError);
  await expect(failing).rejects.toMatchObject({ step: { vi: "Hình mờ và nền" }, reason: { info: { code: "corrupt-pdf" } } });
});

it("uploads only files that were agreed to, or made of them", async () => {
  const agreed = new Set<Blob>();
  const permit = {
    grant: vi.fn(),
    extend: vi.fn((source: Blob, file: Blob) => {
      if (!agreed.has(source)) throw new Error("not agreed");
      agreed.add(file);
    }),
  };
  const source = pdf("a.pdf");
  agreed.add(source.file);
  await runWorkflow(steps("page-numbers", "deskew"), [source], "vi", { ...context(), permit });
  const [, sent] = runner.start.mock.calls[1];
  expect(agreed.has(sent.file.blob)).toBe(true);
  expect(runner.start.mock.calls[1][2].permit).toBe(permit);
});

it("applies the checks of each tool to files made on the way", async () => {
  work = () => made("khoa.pdf");
  await expect(
    runWorkflow(steps("page-numbers", "compress"), [pdf("a.pdf")], "vi", context()),
  ).rejects.toMatchObject({ step: { en: "Compress PDF" }, reason: { info: { code: "encrypted-pdf" } } });
});
