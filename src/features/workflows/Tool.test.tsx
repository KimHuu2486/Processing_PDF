import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../../test/renderUi";
import { load } from "./load";
import { readSaved } from "./savedWorkflows";
import WorkflowsTool from "./Tool";

const runner = vi.hoisted(() => ({ start: vi.fn(), prepare: () => () => {}, requestPermit: vi.fn() }));
const localOnly = vi.hoisted(() => ({ state: "off" }));
vi.mock("../../platform/instance", async (original) => ({
  ...(await original<object>()),
  jobRunner: runner,
  serverTransport: { prewarm: () => () => {}, isConfigured: true },
}));
vi.mock("../../app/localOnly", async (original) => {
  const { allTools } = await import("../../platform/registry");
  return {
    ...(await original<object>()),
    useLocalOnly: () => localOnly.state,
    useAvailableTools: () =>
      localOnly.state === "off" ? allTools : allTools.filter(({ execution }) => execution !== "server"),
  };
});
vi.mock("../shared/pdfMetadata", () => ({ readPdfMetadata: async () => ({ pageCount: 2, encrypted: false }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

const user = userEvent.setup();
const press = (name: string | RegExp) => user.click(screen.getByRole("button", { name }));
const stepNames = () =>
  screen.queryAllByRole("button", { name: /^Tùy chọn của bước/ }).map((row) => row.getAttribute("aria-label")!.split(": ")[1]);
async function add(title: string) {
  await press("Thêm bước");
  const dialog = await screen.findByRole("dialog", { name: "Chọn bước tiếp theo" });
  await user.click(within(dialog).getByRole("button", { name: title }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Chọn bước tiếp theo" })).toBeNull());
}
const upload = (container: HTMLElement, ...names: string[]) =>
  user.upload(
    container.querySelector<HTMLInputElement>("input[type=file][accept*=pdf]")!,
    names.map((name) => new File([name], name, { type: "application/pdf" })),
  );

beforeAll(async () => {
  await load();
});

describe("WorkflowsTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    localOnly.state = "off";
    URL.createObjectURL = () => `blob:${Math.random()}`;
    URL.revokeObjectURL = () => {};
    runner.requestPermit.mockResolvedValue({ grant: vi.fn(), extend: vi.fn() });
    runner.start.mockImplementation((_: unknown, { outputName }: { outputName: string }) => ({
      result: Promise.resolve({ files: [{ name: outputName, mimeType: "application/pdf", blob: new Blob(["x"]) }] }),
      cancel: () => {},
    }));
  });

  it("builds, undoes, saves and opens a workflow", async () => {
    renderUi(<WorkflowsTool />);
    await add("Giảm dung lượng");
    await user.click(screen.getByRole("radio", { name: "Mạnh" }));
    await add("Số trang và đầu, chân trang");
    await press("Đưa bước 2 lên");
    expect(stepNames()).toEqual(["Số trang và đầu, chân trang", "Giảm dung lượng"]);
    await press("Hoàn tác");
    expect(stepNames()).toEqual(["Giảm dung lượng", "Số trang và đầu, chân trang"]);

    await press("Lưu");
    expect(screen.getByText("Đặt tên cho quy trình trước khi lưu.")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Tên quy trình" }), "Gửi thư");
    await press("Lưu");
    expect(screen.getByText("Đã lưu trên máy này.")).toBeInTheDocument();
    expect(readSaved().workflows[0]).toMatchObject({
      name: "Gửi thư",
      steps: [{ tool: "compress", settings: { level: "strong" } }, { tool: "page-numbers" }],
    });

    await press("Quy trình đã lưu (1)");
    await press("Quy trình mới");
    expect(stepNames()).toEqual([]);
    await press("Quy trình đã lưu (1)");
    await press(/^Gửi thư/);
    expect(stepNames()).toHaveLength(2);
  });

  it("deletes a saved workflow and brings it back", async () => {
    renderUi(<WorkflowsTool />);
    await add("Giảm dung lượng");
    await user.type(screen.getByRole("textbox", { name: "Tên quy trình" }), "A");
    await press("Lưu");
    await press("Quy trình đã lưu (1)");
    await press("Xóa A");
    expect(readSaved().workflows).toEqual([]);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hoàn tác" }));
    expect(readSaved().workflows).toHaveLength(1);
  });

  it("asks for what is missing, then runs every file through all steps", async () => {
    const { container } = renderUi(<WorkflowsTool />);
    await press("Chạy quy trình");
    expect(screen.getByRole("alert")).toHaveTextContent("Thêm ít nhất một bước.");
    await add("Giảm dung lượng");
    await add("Hình mờ và nền");
    await press("Chạy quy trình");
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn tệp cần xử lý.");
    await upload(container, "a.pdf", "b.pdf");
    await waitFor(() => expect(screen.getAllByRole("button", { name: /\.pdf/ })).toHaveLength(2));
    await press("Chạy quy trình");
    expect(await screen.findByRole("heading", { name: "Đã xong 2 tệp" })).toBeInTheDocument();
    expect(runner.start).toHaveBeenCalledTimes(4);
    expect(runner.requestPermit).not.toHaveBeenCalled();
  });

  it("names the steps that upload in one question", async () => {
    const { container } = renderUi(<WorkflowsTool />);
    await add("Giảm dung lượng");
    await add("Chỉnh thẳng trang");
    await upload(container, "a.pdf");
    await screen.findByRole("button", { name: /a\.pdf/ });
    await press("Chạy quy trình");
    await screen.findByRole("heading", { name: "Đã chạy xong quy trình" });
    expect(runner.requestPermit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ steps: [{ vi: "Chỉnh thẳng trang", en: expect.any(String) }] }),
    );
  });

  it("offers no step that uploads in Local-only Mode, and explains one that is there", async () => {
    const { rerender } = renderUi(<WorkflowsTool />);
    await add("Chỉnh thẳng trang");
    localOnly.state = "on";
    rerender(<WorkflowsTool />);
    expect(screen.getByText(/hiện không dùng được/)).toBeInTheDocument();
    await press("Thêm bước");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: "Chỉnh thẳng trang" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Giảm dung lượng" })).not.toBeNull();
  });

  it("asks for the password of the last step, and never stores it", async () => {
    const { container } = renderUi(<WorkflowsTool />);
    await add("Giảm dung lượng");
    await add("Đặt mật khẩu");
    await user.type(screen.getByRole("textbox", { name: "Tên quy trình" }), "Khóa");
    await upload(container, "a.pdf");
    await screen.findByRole("button", { name: /a\.pdf/ });
    await press("Chạy quy trình");
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập mật khẩu mới cho bước 2.");
    await user.type(screen.getByLabelText("Mật khẩu mở tệp"), "rat-bi-mat");
    await press("Lưu");
    await press("Chạy quy trình");
    await screen.findByRole("heading", { name: "Đã chạy xong quy trình" });
    expect(runner.start.mock.lastCall![1]).toMatchObject({ openPassword: "rat-bi-mat" });
    expect(screen.queryByRole("button", { name: /^Làm tiếp/ })).toBeNull();
    expect(JSON.stringify({ ...localStorage })).toContain("protect");
    expect(JSON.stringify({ ...localStorage })).not.toContain("rat-bi-mat");

    await press("Đưa bước 2 lên");
    expect(screen.getByText(/^Bước này phải ở cuối/)).toBeInTheDocument();
  });
});
