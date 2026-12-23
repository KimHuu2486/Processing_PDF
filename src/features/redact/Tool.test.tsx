import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import RedactTool from "./Tool";

let job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 3 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }), cleanup: () => {} };
  const document = { numPages: 3, getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});
const find = vi.hoisted(() => vi.fn());
vi.mock("./findText", () => ({ findText: find, measureWithCanvas: () => () => 1 }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<RedactTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("button", { name: "Thêm một vùng" });
  return user;
}
const marks = () => screen.queryAllByRole("button", { name: /^Vùng \d/ });

describe("RedactTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    job = idleJob();
  });

  it("asks for an area first", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Xóa vĩnh viễn" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Kéo trên trang để đánh dấu vùng cần xóa.");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("removes only after the user has confirmed that it is final", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Thêm một vùng" }));
    await user.click(screen.getByRole("button", { name: "Xóa vĩnh viễn 1 vùng" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent(/Tệp mới sẽ không còn nội dung này/);
    expect(dialog).toHaveTextContent(/Trang 1 sẽ thành ảnh/);
    expect(job.run).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Xóa vĩnh viễn" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      areas: [{ pageIndex: 0, x: 200, y: 380, width: 200, height: 40 }],
      dpi: 200,
      outputName: "a_redacted.pdf",
    });
  });

  it("moves, removes and brings back an area from the keyboard", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Thêm một vùng" }));
    const [mark] = marks();
    expect(mark).toHaveFocus();
    fireEvent.keyDown(mark, { key: "Delete" });
    expect(marks()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(marks()).toHaveLength(1);
  });

  it("marks the same place on every page", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Thêm một vùng" }));
    await user.click(screen.getByRole("button", { name: "Thêm vào mọi trang" }));
    expect(await screen.findByRole("button", { name: "Xóa vĩnh viễn 3 vùng" })).toBeVisible();
  });

  it("marks all places of a text", async () => {
    find.mockResolvedValueOnce([{ x: 1, y: 2, width: 30, height: 10 }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ x: 1, y: 2, width: 30, height: 10 }, { x: 1, y: 50, width: 30, height: 10 }]);
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Tìm chữ" }));
    const dialog = screen.getByRole("dialog", { name: "Tìm chữ cần xóa" });
    await user.type(within(dialog).getByRole("textbox", { name: "Chữ cần tìm" }), "Trần");
    await user.click(within(dialog).getByRole("button", { name: "Đánh dấu mọi chỗ" }));
    expect(await screen.findByRole("button", { name: "Xóa vĩnh viễn 3 vùng" })).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Đã đánh dấu 3 chỗ. Hãy xem lại từng trang.")).toBeVisible();
  });

  it("says that scanned pages have no text to find", async () => {
    find.mockResolvedValue([]);
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Tìm chữ" }));
    await user.type(screen.getByRole("textbox", { name: "Chữ cần tìm" }), "Trần");
    await user.click(screen.getByRole("button", { name: "Đánh dấu mọi chỗ" }));
    expect(await screen.findByText(/Không tìm thấy chữ này. Trang quét/)).toBeVisible();
  });

  it("tells the user to check the result", async () => {
    job = idleJob({
      status: "done",
      files: [{ name: "a_redacted.pdf", mimeType: "application/pdf", size: 10, url: "blob:x", blob: new Blob(["x"]) }],
    });
    await open();
    expect(screen.getByText(/Hãy mở tệp mới và kiểm tra từng trang trước khi gửi/)).toBeVisible();
  });
});
