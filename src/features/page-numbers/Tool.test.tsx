import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PageNumbersTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 5 }),
}));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<PageNumbersTool />);
  await user.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  await screen.findByRole("spinbutton", { name: "Từ trang" });
  const fill = async (name: string, value: string) => {
    const field = screen.getByRole("spinbutton", { name });
    await user.clear(field);
    await user.type(field, value);
  };
  return { user, container, fill };
}

const previewTexts = (container: HTMLElement) => [...container.querySelectorAll("svg text")].map((item) => item.textContent);

describe("PageNumbersTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = "";
  });

  it("shows the number of the previewed page where the result will have it", async () => {
    const { container, fill } = await open();
    await vi.waitFor(() => expect(previewTexts(container)).toEqual(["1"]));
    expect(container.querySelector("svg text")).toHaveAttribute("font-size", "12");

    await fill("Từ trang", "2");
    expect(previewTexts(container)).toEqual([]);
    expect(screen.getByText("Trang này không thay đổi.")).toBeInTheDocument();

    await fill("Số bắt đầu", "7");
    await fill("Xem trước trang", "3");
    expect(previewTexts(container)).toEqual(["8"]);
  });

  it("numbers every page with one press, and sends lengths in points", async () => {
    const { user, fill } = await open();
    const submit = () => user.click(screen.getByRole("button", { name: "Thêm số trang" }));
    await submit();
    expect(job.run).toHaveBeenLastCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      range: { start: 1, end: 5 },
      template: "{page}",
      style: "decimal",
      startNumber: 1,
      position: "bottom-center",
      facingPages: false,
      fontSize: 12,
      margin: expect.closeTo(28.35, 2),
      outputName: "a_numbered.pdf",
    });

    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    await user.type(screen.getByRole("textbox", { name: "Chữ trước số" }), "Trang ");
    await user.click(screen.getByRole("checkbox", { name: /Kèm số cuối cùng/ }));
    await user.click(screen.getByRole("checkbox", { name: "In hai mặt" }));
    await fill("Lề (mm)", "20");
    await submit();
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ template: "Trang {page} / {total}", facingPages: true, margin: expect.closeTo(56.69, 2) }),
    );
  });

  it("does not run while a field holds a value that is not accepted, or the style has no such number", async () => {
    const { user, fill } = await open();
    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    await fill("Cỡ chữ (pt)", "99");
    await user.click(screen.getByRole("button", { name: "Thêm số trang" }));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    await fill("Cỡ chữ (pt)", "10");
    await user.click(screen.getByRole("button", { name: /Kiểu số/ }));
    await user.click(await screen.findByRole("option", { name: "i, ii, iii" }));
    await fill("Số bắt đầu", "0");
    await user.click(screen.getByRole("button", { name: "Thêm số trang" }));
    expect(screen.getByRole("alert")).toHaveTextContent("từ 1 đến 3999");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("writes a header and a footer, with buttons for number, count and date", async () => {
    window.location.hash = "#/page-numbers?mode=header-footer";
    const { user, container } = await open();
    await vi.waitFor(() => expect(previewTexts(container)).toEqual(["1 / 5"]));
    await user.type(screen.getByRole("textbox", { name: "Trên trái" }), "Báo cáo");
    expect(screen.getByText("Chèn vào ô Trên trái")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ngày" }));
    expect(screen.getByRole("textbox", { name: "Trên trái" })).toHaveValue("Báo cáo {ngày}");
    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    const date = screen.getByLabelText("Ngày cần ghi");
    await user.clear(date);
    await user.type(date, "2026-03-05");
    expect(previewTexts(container)).toEqual(["Báo cáo 05/03/2026", "1 / 5"]);
    await user.click(screen.getByRole("button", { name: "Thêm đầu và chân trang" }));
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({
        header: { left: "Báo cáo {date}", center: "", right: "" },
        footer: { left: "", center: "{page} / {total}", right: "" },
        date: "2026-03-05",
        locale: "vi",
      }),
    );
  });

  it("asks for a text when header and footer are empty", async () => {
    window.location.hash = "#/page-numbers?mode=header-footer";
    const { user } = await open();
    await user.clear(screen.getByRole("textbox", { name: "Dưới giữa" }));
    await user.click(screen.getByRole("button", { name: "Thêm đầu và chân trang" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập nội dung cho ít nhất một vị trí");
    expect(job.run).not.toHaveBeenCalled();
  });
});
