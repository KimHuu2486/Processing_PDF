import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import Tool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 5 }),
}));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/pdfPreview", () => ({
  PdfPageCanvas: ({ pageNumber }: { pageNumber: number }) => <canvas data-page={pageNumber} />,
}));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { getPage: async () => page };
  return { usePdfDocument: (file: File | null) => ({ document: file && document, loading: false, error: null }) };
});

async function open(mode = "") {
  window.location.hash = `#/tool${mode && `?mode=${mode}`}`;
  const user = userEvent.setup();
  const { container } = renderUi(<Tool />);
  await user.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  await vi.waitFor(() => expect(container.querySelector("canvas")).not.toBeNull());
  const fill = async (name: string, value: string) => {
    const field = screen.getByRole("spinbutton", { name });
    await user.clear(field);
    await user.type(field, value);
  };
  const choose = async (field: RegExp, option: string) => {
    await user.click(screen.getByRole("button", { name: field }));
    await user.click(await screen.findByRole("option", { name: option }));
  };
  const press = (name: string) => user.click(screen.getByRole("button", { name }));
  return { user, container, fill, choose, press };
}

beforeEach(() => vi.clearAllMocks());

const shownPages = (container: HTMLElement) =>
  [...container.querySelectorAll("canvas")].map((canvas) => Number(canvas.dataset.page));

describe("PageLayoutTool", () => {
  it("puts two upright pages side by side with one press", async () => {
    const { container, fill, press } = await open();
    await vi.waitFor(() => expect(shownPages(container)).toEqual([1, 2]));
    expect(screen.getByText("Kết quả có 3 tờ.")).toBeInTheDocument();
    expect(screen.getByText(/sẽ không còn dùng được/)).toBeInTheDocument();
    await fill("Xem trước tờ", "3");
    await vi.waitFor(() => expect(shownPages(container)).toEqual([5]));
    await press("Xếp trang");
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ columns: 2, rows: 1, orientation: "auto", order: "rows", outputName: "a_sheets.pdf" }),
    );
  });

  it("turns the grid to suit the paper", async () => {
    const { choose, press } = await open();
    await press("Thêm tùy chọn");
    await choose(/Hướng giấy/, "Dọc");
    await choose(/Số trang mỗi tờ/, "6");
    await press("Xếp trang");
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ columns: 2, rows: 3 }));
  });

  it("does not run when the margins leave no room", async () => {
    const { choose, fill, press } = await open();
    await press("Thêm tùy chọn");
    await choose(/Số trang mỗi tờ/, "16");
    await fill("Khoảng cách giữa các trang (mm)", "70");
    await press("Xếp trang");
    expect(screen.getByRole("alert")).toHaveTextContent("quá lớn so với khổ giấy");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("shows both sides of a booklet and says how to print it", async () => {
    const { container, fill, press } = await open("booklet");
    await vi.waitFor(() => expect(shownPages(container)).toEqual([1]));
    await fill("Xem trước mặt giấy", "2");
    await vi.waitFor(() => expect(shownPages(container)).toEqual([2]));
    expect(screen.getByText(/Cần 2 tờ giấy\. In hai mặt.*3 trang trống/)).toBeInTheDocument();
    await press("Tạo sổ gấp");
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ binding: "left", outputName: "a_booklet.pdf" }));
  });

  it("cuts chosen pages and shows the order of the halves", async () => {
    const { user, container, press } = await open("halves");
    const order = () => [...container.querySelectorAll("svg text")].map((item) => item.textContent);
    await vi.waitFor(() => expect(order()).toEqual(["1", "2"]));
    await user.click(screen.getByRole("checkbox", { name: "Nửa phải trước" }));
    expect(order()).toEqual(["2", "1"]);
    await press("Thêm tùy chọn");
    await user.type(screen.getByRole("textbox", { name: "Trang áp dụng" }), "2");
    expect(order()).toEqual([]);
    await press("Cắt đôi trang");
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndices: [1], cut: "left-right", reverse: true, outputName: "a_halves.pdf" }),
    );
  });
});
