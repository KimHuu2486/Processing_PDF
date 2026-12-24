import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { takeFiles } from "../../app/openFiles";
import { holdRoute } from "../../app/useHashRoute";
import { setLocale } from "../../platform/i18n";
import type { JobView } from "../../platform/useJob";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import tool from "../merge/tool";
import { JobAction, type JobActionProps } from "./JobAction";
import { useToolJob } from "./useToolJob";

let job = idleJob();
const zip = vi.hoisted(() => ({ start: vi.fn(), prepare: vi.fn(() => () => {}) }));
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../../platform/instance", () => ({ privacyPolicy: { localOnly: false }, jobRunner: zip }));
vi.mock("../../app/useHashRoute", async (original) => ({
  ...(await original<typeof import("../../app/useHashRoute")>()),
  holdRoute: vi.fn(() => release),
}));
const release = vi.hoisted(() => vi.fn());

const pdf = (name: string) => ({
  name,
  mimeType: "application/pdf",
  size: 2048,
  url: `blob:${name}`,
  blob: new Blob(["x"], { type: "application/pdf" }),
});
const execution = { kind: "local", local: { id: "merge", validate: () => {} } } as const;
const onRun = vi.fn();
const preventDownload = (event: Event) => event.preventDefault();
const onStartOver = vi.fn();

interface ScreenProps extends Partial<JobActionProps> {
  input?: string;
  hasEdits?: boolean;
}
function Screen({ input = "a", hasEdits, ...props }: ScreenProps) {
  const toolJob = useToolJob(execution, { changes: [input], hasEdits });
  return (
    <JobAction
      tool={tool}
      job={toolJob}
      label="Gộp PDF"
      onRun={onRun}
      doneTitle="Đã gộp 2 tệp"
      onStartOver={onStartOver}
      {...props}
    />
  );
}
const show = (state: Partial<JobView>, props: ScreenProps = {}) => {
  job = idleJob(state);
  return renderUi(<Screen {...props} />);
};

describe("JobAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    job = idleJob();
  });
  afterEach(() => {
    document.removeEventListener("click", preventDownload);
    act(() => setLocale("vi"));
    window.location.hash = "";
  });

  it("runs, or says what is missing", async () => {
    const user = userEvent.setup();
    const { rerender } = renderUi(<Screen missing="Thêm một tệp nữa." />);
    await user.click(screen.getByRole("button", { name: "Gộp PDF" }));
    expect(onRun).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Thêm một tệp nữa.");
    rerender(<Screen />);
    await user.click(screen.getByRole("button", { name: "Gộp PDF" }));
    expect(onRun).toHaveBeenCalledOnce();
  });

  it("shows the message and percentage of a running job", () => {
    show({
      status: "processing",
      progress: {
        phase: "processing",
        fraction: 0.5,
        message: { key: "core.job.adding-image", params: { current: 1, total: 2 } },
      },
    });
    expect(screen.getByText("Đang thêm ảnh 1 / 2")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "45");
  });

  it("offers no download when the job found something but made no file", () => {
    show({ status: "done", files: [], warnings: [{ key: "core.error.worker" }] });
    expect(screen.getByRole("heading", { name: "Đã gộp 2 tệp" })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Làm tệp khác" })).toBeInTheDocument();
  });

  it("explains the wait for a sleeping server and leaves a way out", async () => {
    const user = userEvent.setup();
    const onUseBrowser = vi.fn();
    const startedAt = Date.now() - 95_000;
    show({ status: "processing", progress: { phase: "waking", fraction: null, startedAt } }, { onUseBrowser });
    expect(screen.getByText("Đang khởi động máy chủ")).toBeInTheDocument();
    expect(screen.getByText(/Tệp chưa được gửi đi/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Xử lý trên máy này" }));
    expect(job.cancel).toHaveBeenCalledOnce();
    expect(onUseBrowser).toHaveBeenCalledOnce();
  });

  it("offers a remedy and the browser after a problem with the server", async () => {
    const user = userEvent.setup();
    const error = { code: "internal", server: "validation-failed", message: { key: "core.error.internal" }, retryable: false } as const;
    const remedy = { label: "Cách khác", onAction: vi.fn() };
    show({ status: "error", error }, { remedy, onUseBrowser: vi.fn() });
    expect(within(screen.getByRole("alert").parentElement!).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Cách khác", "Xử lý trên máy này", "Đóng",
    ]);
    await user.click(screen.getByRole("button", { name: "Cách khác" }));
    expect(remedy.onAction).toHaveBeenCalledOnce();
  });

  it("puts the heading and facts of the result first", () => {
    show(
      { status: "done", files: [pdf("a.pdf")], title: { key: "core.error.cancelled" }, notes: [{ key: "core.error.timeout" }] },
      { note: "Ghi chú." },
    );
    expect(screen.getByRole("heading", { name: "Đã hủy." })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Quá thời gian chờ xử lý.");
    expect(screen.getByText("Ghi chú.")).toBeInTheDocument();
  });

  it("shows no percentage while the job is waiting", () => {
    show({ status: "processing", progress: { phase: "queued", fraction: null } });
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
  });

  it("keeps the files after a cancel and says so", async () => {
    const user = userEvent.setup();
    const { rerender } = show({ status: "processing" });
    await user.click(screen.getByRole("button", { name: "Hủy" }));
    expect(job.cancel).toHaveBeenCalledOnce();
    job = idleJob();
    rerender(<Screen />);
    expect(screen.getByText("Đã hủy. Tệp và tùy chọn vẫn còn.")).toBeInTheDocument();
    expect(onStartOver).not.toHaveBeenCalled();
  });

  it("offers one direct download for a single PDF, with every warning", () => {
    show({
      status: "done",
      files: [pdf("a.pdf")],
      warnings: [{ key: "core.job.queued" }, { key: "core.copy.form-detached", params: { pages: "2" } }],
    });
    expect(screen.getByRole("heading", { name: "Đã gộp 2 tệp" })).toBeInTheDocument();
    expect(screen.getByText(/^a\.pdf, 2\sKB$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tải xuống" })).toHaveAttribute("download", "a.pdf");
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText(/^Trang 2 của tệp kết quả/)).toBeInTheDocument();
  });

  it("lists several files and packs them into one ZIP on request", async () => {
    const user = userEvent.setup();
    zip.start.mockReturnValue({
      result: Promise.resolve({ files: [{ name: "a.zip", mimeType: "application/zip", blob: new Blob(["z"]) }] }),
      cancel: vi.fn(),
    });
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download);
    });
    show({ status: "done", files: [pdf("a.pdf"), pdf("b.pdf")] });
    expect(screen.getByRole("link", { name: /^a\.pdf/ })).toHaveAttribute("href", "blob:a.pdf");
    expect(screen.getByRole("link", { name: /^b\.pdf/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tải tất cả (ZIP)" }));
    expect(zip.start.mock.calls[0][1]).toMatchObject({
      files: [{ name: "a.pdf" }, { name: "b.pdf" }],
      outputName: "a.zip",
    });
    await vi.waitFor(() => expect(saved).toEqual(["a.zip"]));
    vi.mocked(HTMLAnchorElement.prototype.click).mockRestore();
  });

  it("says when the ZIP could not be made and keeps the single downloads", async () => {
    const user = userEvent.setup();
    zip.start.mockImplementation(() => ({ result: Promise.reject(new Error("memory")), cancel: vi.fn() }));
    show({ status: "done", files: [pdf("a.pdf"), pdf("b.pdf")] });
    await user.click(screen.getByRole("button", { name: "Tải tất cả (ZIP)" }));
    expect(await screen.findByText(/Không tạo được tệp ZIP/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^a\.pdf/ })).toBeInTheDocument();
  });

  it("carries the result to another tool that takes it", async () => {
    const user = userEvent.setup();
    show({ status: "done", files: [pdf("a.pdf")] });
    await user.click(screen.getByRole("button", { name: "Làm tiếp với tệp này" }));
    expect(screen.queryByRole("menuitem", { name: "Gộp PDF" })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Ảnh sang PDF" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Tách PDF" }));
    expect(window.location.hash).toBe("#/split");
    expect(takeFiles("split")).toEqual([expect.objectContaining({ name: "a.pdf", type: "application/pdf" })]);
  });

  it("names the failing file, follows the language and offers what can help", async () => {
    const user = userEvent.setup();
    const error = { code: "corrupt-pdf", message: { key: "core.error.corrupt-pdf" }, file: "a.pdf", retryable: false } as const;
    const { rerender } = show({ status: "error", error });
    expect(screen.getByRole("alert")).toHaveTextContent("Không xử lý được a.pdf");
    expect(screen.getByRole("alert")).toHaveTextContent("Không thể đọc tệp PDF");
    expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
    act(() => setLocale("en"));
    expect(screen.getByRole("alert")).toHaveTextContent("a.pdf could not be processed");
    act(() => setLocale("vi"));
    job = idleJob({ status: "error", error: { ...error, retryable: true } });
    rerender(<Screen />);
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRun).toHaveBeenCalledOnce();
  });

  it("drops an outdated result as soon as the input changes", () => {
    const { rerender } = show({ status: "done", files: [pdf("a.pdf")] });
    rerender(<Screen input="a" />);
    expect(job.reset).not.toHaveBeenCalled();
    rerender(<Screen input="b" />);
    expect(job.reset).toHaveBeenCalledOnce();
  });

  it("guards edits and results until they are downloaded", () => {
    const { rerender } = renderUi(<Screen />);
    expect(holdRoute).not.toHaveBeenCalled();
    rerender(<Screen hasEdits />);
    expect(holdRoute).toHaveBeenCalledOnce();
    job = idleJob({ status: "done", files: [pdf("a.pdf")] });
    rerender(<Screen hasEdits />);
    release.mockClear();
    const link = screen.getByRole("link", { name: "Tải xuống" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(release).toHaveBeenCalled();
    rerender(<Screen hasEdits input="b" />);
    expect(holdRoute).toHaveBeenCalledTimes(2);
  });

  it("keeps several results until each one or the ZIP was downloaded", async () => {
    const user = userEvent.setup();
    document.addEventListener("click", preventDownload);
    show({ status: "done", files: [pdf("a.pdf"), pdf("b.pdf")] });
    const startOver = screen.getByRole("button", { name: "Làm tệp khác" });
    await user.click(screen.getByRole("link", { name: /^a\.pdf/ }));
    expect(release).not.toHaveBeenCalled();
    await user.click(startOver);
    expect(onStartOver).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Hủy" }));
    await user.click(screen.getByRole("link", { name: /^b\.pdf/ }));
    expect(release).toHaveBeenCalled();
    await user.click(startOver);
    expect(onStartOver).toHaveBeenCalledOnce();
  });

  it("takes the ZIP for all results", async () => {
    const user = userEvent.setup();
    zip.start.mockReturnValue({
      result: Promise.resolve({ files: [{ name: "a.zip", mimeType: "application/zip", blob: new Blob(["z"]) }] }),
      cancel: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    show({ status: "done", files: [pdf("a.pdf"), pdf("b.pdf")] });
    expect(release).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Tải tất cả (ZIP)" }));
    await vi.waitFor(() => expect(release).toHaveBeenCalled());
    vi.mocked(HTMLAnchorElement.prototype.click).mockRestore();
  });

  it("guards a running job", () => {
    const { rerender } = show({ status: "processing" });
    expect(holdRoute).toHaveBeenCalledOnce();
    job = idleJob();
    rerender(<Screen />);
    expect(release).toHaveBeenCalledOnce();
  });

  it("asks before it starts over only when a result would be lost", async () => {
    const user = userEvent.setup();
    show({ status: "done", files: [pdf("a.pdf")] });
    await user.click(screen.getByRole("button", { name: "Làm tệp khác" }));
    expect(onStartOver).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Bắt đầu lại" }));
    expect(onStartOver).toHaveBeenCalledOnce();
  });
});
