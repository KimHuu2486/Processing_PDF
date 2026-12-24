import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import type { JobOutput } from "../../platform/job";
import type { Execution, JobOptions } from "../../platform/runner";
import { serverError } from "../../platform/serverErrors";
import { renderUi } from "../../test/renderUi";
import MetadataTool from "../metadata/Tool";
import PageColorsTool from "../page-colors/Tool";
import WordTool from "../pdf-to-word/Tool";
import SplitTool from "../split/Tool";

interface Input {
  file: { name: string };
  outputName: string;
  password?: string;
  pages?: unknown;
  method?: unknown;
}
const runner = vi.hoisted(() => ({
  start: vi.fn(),
  prepare: () => () => {},
  requestPermit: vi.fn(),
  willUpload: () => false,
}));
vi.mock("../../platform/instance", async (original) => ({
  ...(await original<object>()),
  jobRunner: runner,
  serverTransport: { prewarm: () => () => {}, isConfigured: true },
}));
vi.mock("../../platform/useJob", async () => {
  const { idleJob } = await import("../../test/job");
  const job = idleJob();
  return { useJob: () => job };
});
const route = vi.hoisted(() => ({ release: vi.fn(), hold: vi.fn() }));
vi.mock("../../app/useHashRoute", async (original) => ({ ...(await original<object>()), holdRoute: route.hold }));
vi.mock("./pdfMetadata", () => ({
  readPdfMetadata: async (file: File) => {
    if (file.name.startsWith("khoa")) throw new JobError("encrypted-pdf");
    return { pageCount: 4, encrypted: false };
  },
}));
vi.mock("./PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("./PageView", () => ({ PageView: () => null }));

const user = userEvent.setup();
const pdf = (name: string) => new File([name], name, { type: "application/pdf" });
const inputs = () => runner.start.mock.calls.map(([, input]) => input as Input);
let work: (input: Input) => Promise<JobOutput>;

async function open(tool: React.ReactElement, ...names: string[]) {
  const { container } = renderUi(tool);
  await user.upload(container.querySelector<HTMLInputElement>("input[type=file]")!, names.map(pdf));
  await waitFor(() => expect(screen.getAllByRole("button", { name: /\.pdf/ })).toHaveLength(names.length));
}
const preventDownload = (event: Event) => event.preventDefault();
const press = (name: string | RegExp) => user.click(screen.getByRole("button", { name }));

describe("a tool with several files", () => {
  afterEach(() => document.removeEventListener("click", preventDownload));
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = () => `blob:${Math.random()}`;
    URL.revokeObjectURL = () => {};
    vi.spyOn(console, "error").mockImplementation(() => {});
    work = async ({ outputName }) => ({
      files: [{ name: outputName, mimeType: "application/pdf", blob: new Blob(["ok"]) }],
    });
    runner.start.mockImplementation((_: Execution<Input>, input: Input, options?: JobOptions) => {
      void options;
      return { result: work(input), cancel: () => {} };
    });
    route.hold.mockReturnValue(route.release);
    runner.requestPermit.mockResolvedValue({ grant: vi.fn(), extend: vi.fn() });
  });

  it("does the same to every page of every file, and names the results apart", async () => {
    await open(<PageColorsTool />, "a.pdf", "a.pdf", "b.pdf");
    expect(screen.getByText("Tùy chọn áp dụng cho mọi trang của cả 3 tệp.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Trang" })).toBeNull();
    await press("Đổi màu trang");
    expect(await screen.findByRole("heading", { name: "Đã xong 3 tệp" })).toBeInTheDocument();
    expect(inputs().map(({ pages }) => pages)).toEqual([undefined, undefined, undefined]);
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("download")).filter(Boolean);
    expect(links.sort()).toEqual(["a_gray (2).pdf", "a_gray.pdf", "b_gray.pdf"]);
    expect(runner.requestPermit).not.toHaveBeenCalled();
  });

  it("goes on after a file that fails, and does only that one again", async () => {
    const good = work;
    work = async (input) => {
      if (input.file.name === "b.pdf") throw new JobError("corrupt-pdf");
      return good(input);
    };
    await open(<PageColorsTool />, "a.pdf", "b.pdf", "c.pdf");
    await press("Đổi màu trang");
    expect(await screen.findByRole("heading", { name: "Xong 2 tệp, 1 tệp bị lỗi" })).toBeInTheDocument();
    work = good;
    await press("Thử lại tệp lỗi");
    expect(await screen.findByRole("heading", { name: "Đã xong 3 tệp" })).toBeInTheDocument();
    expect(inputs().map(({ file }) => file.name)).toEqual(["a.pdf", "b.pdf", "c.pdf", "b.pdf"]);
  });

  it("guards the run and every result that was not downloaded", async () => {
    const good = work;
    let finish = () => {};
    work = (input) => new Promise((resolve) => { finish = () => resolve(good(input)); });
    await open(<PageColorsTool />, "a.pdf", "b.pdf");
    expect(route.hold).not.toHaveBeenCalled();
    await press("Đổi màu trang");
    expect(route.hold).toHaveBeenCalledOnce();
    work = good;
    finish();
    await screen.findByRole("heading", { name: "Đã xong 2 tệp" });
    document.addEventListener("click", preventDownload);
    expect(route.release).not.toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: /^a_gray/ }));
    expect(route.release).not.toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: /^b_gray/ }));
    expect(route.release).toHaveBeenCalledOnce();
  });

  it("asks once for all uploads, with a password for each locked file", async () => {
    await open(<WordTool />, "a.pdf", "khoa.pdf");
    await press("Chuyển sang Word");
    expect(runner.start).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Mật khẩu của khoa.pdf"), "bí mật");
    await press("Chuyển sang Word");
    await screen.findByRole("heading", { name: "Đã xong 2 tệp" });
    expect(runner.requestPermit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        hasPassword: true,
        files: [expect.objectContaining({ name: "a.pdf" }), expect.objectContaining({ name: "khoa.pdf" })],
      }),
    );
    expect(inputs().map(({ password }) => password)).toEqual([undefined, "bí mật"]);
  });

  it("keeps finished files when a password is typed for one that the server found locked", async () => {
    const good = work;
    work = async (input) => {
      if (input.file.name === "b.pdf" && !input.password) throw serverError("encrypted-pdf");
      return good(input);
    };
    await open(<WordTool />, "a.pdf", "b.pdf");
    await press("Chuyển sang Word");
    await screen.findByRole("heading", { name: "Xong 1 tệp, 1 tệp bị lỗi" });
    await user.type(await screen.findByLabelText("Mật khẩu của b.pdf"), "x");
    await press("Thử lại tệp lỗi");
    await screen.findByRole("heading", { name: "Đã xong 2 tệp" });
    expect(inputs().map(({ file, password }) => [file.name, password])).toEqual([
      ["a.pdf", undefined],
      ["b.pdf", undefined],
      ["b.pdf", "x"],
    ]);
  });

  it("offers only what suits every file", async () => {
    await open(<SplitTool />, "a.pdf", "b.pdf");
    const methods = within(screen.getByRole("radiogroup", { name: "Cách tách" })).getAllByRole("radio");
    expect(methods).toHaveLength(3);
    expect(screen.getByText("Kết quả: 8 tệp.")).toBeInTheDocument();
    await press("Tách PDF");
    await waitFor(() => expect(inputs().map(({ method }) => method)).toEqual([{ kind: "single" }, { kind: "single" }]));
  });

  it("removes the details of several files, and explains why they cannot be edited together", async () => {
    await open(<MetadataTool />, "a.pdf", "b.pdf");
    expect(screen.getByText(/Mở từng tệp một/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    await press("Xóa tất cả thông tin");
    await screen.findByRole("heading", { name: "Đã xong 2 tệp" });
    expect(inputs().map(({ outputName }) => outputName)).toContain("b_details.pdf");
  });
});
