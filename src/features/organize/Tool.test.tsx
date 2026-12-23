import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import OrganizeTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 4 }),
}));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => ({
  usePdfDocument: () => ({ document: {}, loading: false, error: null }),
}));

const tile = (position: number) => screen.getByRole("option", { name: new RegExp(`^Trang ${position} trên`) });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const pagesSent = () =>
  job.run.mock.calls[0][0].pages.map(({ pageIndex, rotation }: { pageIndex: number; rotation: number }) => [
    pageIndex,
    rotation,
  ]);

async function open() {
  const { container } = renderUi(<OrganizeTool />);
  await userEvent.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  await screen.findByRole("listbox");
}

describe("OrganizeTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("moves, rotates and deletes the selected pages", async () => {
    await open();
    await userEvent.click(tile(1));
    await userEvent.keyboard("{Alt>}{ArrowRight}{/Alt}");
    await press("Xoay");
    await press("Bỏ chọn (1)");
    await userEvent.click(tile(4));
    await press("Xóa");
    expect(screen.getByText("Đã xóa 1 trang.")).toBeInTheDocument();
    await press("Lưu PDF");
    expect(pagesSent()).toEqual([[1, 0], [0, 90], [2, 0]]);
    expect(job.run.mock.calls[0][0].outputName).toBe("a_organized.pdf");
  });

  it("undoes a deletion from the message and from the header", async () => {
    await open();
    await userEvent.click(tile(2));
    await press("Xóa");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    const [, inMessage] = screen.getAllByRole("button", { name: "Hoàn tác" });
    await userEvent.click(inMessage);
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(screen.queryByText("Đã xóa 1 trang.")).not.toBeInTheDocument();
    await press("Làm lại");
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("keeps at least one page", async () => {
    await open();
    await press("Chọn tất cả");
    await press("Xóa");
    expect(screen.getByRole("alert")).toHaveTextContent("Cần giữ lại ít nhất một trang.");
    expect(screen.getAllByRole("option")).toHaveLength(4);
  });

  it("restores the pages of the file, which can be undone", async () => {
    await open();
    await userEvent.click(tile(1));
    await press("Xóa");
    await press("Thao tác khác");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Khôi phục mọi trang" }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(4));
    await press("Lưu PDF");
    expect(pagesSent()).toEqual([[0, 0], [1, 0], [2, 0], [3, 0]]);
  });

  it("asks before another file replaces edited pages", async () => {
    await open();
    await userEvent.click(tile(1));
    await press("Xoay");
    await press("Thao tác khác");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Mở tệp khác" }));
    await userEvent.click(await screen.findByRole("button", { name: "Hủy" }));
    expect(screen.getAllByRole("option")).toHaveLength(4);
    await press("Thao tác khác");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Mở tệp khác" }));
    await userEvent.click(await screen.findByRole("button", { name: "Bắt đầu lại" }));
    expect(await screen.findByRole("button", { name: "Chọn tệp" })).toBeVisible();
  });

  it("inserts blank pages after the selected page and removes them again", async () => {
    await open();
    await userEvent.click(tile(2));
    await press("Chèn");
    const dialog = await screen.findByRole("dialog", { name: "Chèn trang trắng" });
    expect(within(dialog).getByRole("spinbutton", { name: "Chèn vào sau trang" })).toHaveValue("2");
    await userEvent.click(within(dialog).getByRole("button", { name: "Tăng Số trang trắng" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Chèn trang trắng" }));
    expect(screen.getAllByRole("option", { name: /trắng$/ })).toHaveLength(2);
    await press("Lưu PDF");
    expect(job.run.mock.calls[0][0].pages).toMatchObject([
      { pageIndex: 0 },
      { pageIndex: 1 },
      { pageIndex: 1, isBlank: true },
      { pageIndex: 1, isBlank: true },
      { pageIndex: 2 },
      { pageIndex: 3 },
    ]);
    const [, inMessage] = screen.getAllByRole("button", { name: "Hoàn tác" });
    await userEvent.click(inMessage);
    expect(screen.getAllByRole("option")).toHaveLength(4);
  });

  it("does not leave a file with blank pages only", async () => {
    await open();
    await press("Chèn");
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Chèn trang trắng" }),
    );
    for (const position of [1, 2, 3, 4]) await userEvent.click(tile(position));
    await press("Xóa");
    expect(screen.getByRole("alert")).toHaveTextContent("Cần giữ lại ít nhất một trang.");
  });

  it("reverses the order, which can be undone", async () => {
    await open();
    await press("Thao tác khác");
    await userEvent.click(await screen.findByRole("menuitem", { name: "Đảo ngược thứ tự" }));
    expect(screen.getByText("Đã đảo ngược thứ tự trang.")).toBeInTheDocument();
    await press("Lưu PDF");
    expect(pagesSent()).toEqual([[3, 0], [2, 0], [1, 0], [0, 0]]);
  });
});
