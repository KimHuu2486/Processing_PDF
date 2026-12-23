import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Bookmark } from "../../pdf/bookmarkTree";
import { idleJob } from "../../test/job";
import { dataOf, readingRunner } from "../../test/readingRunner";
import { renderUi } from "../../test/renderUi";
import BookmarksTool from "./Tool";

const job = idleJob();
const list = vi.hoisted(() => ({ bookmarks: [] as Bookmark[] }));
const file = new File(["pdf"], "sach.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../../platform/instance", () => readingRunner(async () => dataOf({ pageCount: 5, bookmarks: list.bookmarks })));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/PagePreview", () => ({ PagePreview: () => null }));

const node = (title: string, change: Partial<Bookmark> = {}): Bookmark => ({ title, pageIndex: 0, children: [], ...change });

async function open(bookmarks: Bookmark[]) {
  list.bookmarks = bookmarks;
  const user = userEvent.setup();
  const { container } = renderUi(<BookmarksTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByRole("button", { name: "Thêm dấu trang" });
  return user;
}
const press = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
  user.click(screen.getByRole("button", { name }));
const saved = () => (vi.mocked(job.run).mock.lastCall![0] as { bookmarks: Bookmark[] }).bookmarks;

describe("BookmarksTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps what the screen does not show, and forgets the old position with a new page", async () => {
    const user = await open([node("A", { bold: true, view: ["XYZ", 0, 700, null] }), node("B", { view: ["Fit"] })]);
    await press(user, "Lưu mục lục");
    expect(screen.getByRole("alert")).toHaveTextContent("Hãy thêm hoặc sửa ít nhất một dấu trang.");
    await press(user, /^A/);
    const page = screen.getByRole("spinbutton", { name: "Mở trang" });
    await user.clear(page);
    await user.type(page, "4");
    await press(user, "Lưu mục lục");
    expect(saved()).toEqual([node("A", { bold: true, pageIndex: 3 }), node("B", { view: ["Fit"] })]);
  });

  it("undoes the typing of a name as one step", async () => {
    const user = await open([node("A")]);
    await press(user, /^A/);
    await user.type(screen.getByRole("textbox", { name: "Tên" }), "bc");
    expect(screen.getByRole("button", { name: /^Abc/ })).toBeInTheDocument();
    await press(user, /^Hoàn tác/);
    expect(screen.getByRole("button", { name: /^A ?trang/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Hoàn tác/ })).toBeDisabled();
  });

  it("does not save a page number that the file does not have", async () => {
    const user = await open([node("A")]);
    await press(user, /^A/);
    await user.type(screen.getByRole("textbox", { name: "Tên" }), "b");
    const page = screen.getByRole("spinbutton", { name: "Mở trang" });
    await user.clear(page);
    await user.type(page, "9");
    await press(user, "Lưu mục lục");
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").map(({ textContent }) => textContent).join()).toContain("Kiểm tra lại số trang");
  });

  it("opens a long list with only its top level", async () => {
    await open([node("Phần 1", { children: Array.from({ length: 120 }, (_, index) => node(`Mục ${index}`)) })]);
    expect(screen.queryByRole("button", { name: /^Mục 5/ })).not.toBeInTheDocument();
    await press(userEvent.setup(), "Hiện các mục trong Phần 1");
    expect(screen.getByRole("button", { name: /^Mục 5 ?trang/ })).toBeInTheDocument();
  });

  it("shows an entry that is moved into a collapsed one", async () => {
    const user = await open([node("A", { children: [node("A1")] }), node("B")]);
    await press(user, "Ẩn các mục trong A");
    await press(user, /^B ?trang/);
    await press(user, "Vào trong một cấp");
    expect(screen.getByRole("button", { name: /^B ?trang/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^A1/ })).toBeInTheDocument();
  });
});
