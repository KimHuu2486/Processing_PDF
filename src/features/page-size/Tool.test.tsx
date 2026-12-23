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

const MM = 72 / 25.4;
/** The previewed page on its paper. */
const placed = (container: HTMLElement) => (container.querySelector("canvas")!.parentElement as HTMLElement).style;

describe("PageSizeTool", () => {
  it("fits every page on A4 with one press", async () => {
    const { press } = await open();
    await press("Đổi khổ giấy");
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: undefined,
      outputName: "a_resized.pdf",
      size: { width: expect.closeTo(210 * MM, 3), height: expect.closeTo(297 * MM, 3) },
      orientation: "auto",
      content: "fit",
    });
  });

  it("shows where the page lies on its own paper size, and says what is cut off", async () => {
    const { user, container, choose, fill, press } = await open();
    await choose(/Khổ giấy/, "Kích thước khác");
    await fill("Chiều rộng (mm)", "100");
    await fill("Chiều cao (mm)", "100");
    expect(parseFloat(placed(container).height)).toBeCloseTo(100);
    expect(parseFloat(placed(container).width)).toBeCloseTo(75);
    await user.click(screen.getByRole("radio", { name: "Giữ cỡ cũ" }));
    expect(parseFloat(placed(container).height)).toBeCloseTo(800 / MM);
    expect(screen.getByText(/vẫn còn trong tệp/)).toBeInTheDocument();
    await press("Đổi khổ giấy");
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ content: "keep" }));
  });

  it("adds margins in millimetres and needs at least one", async () => {
    const { user, container, fill, press } = await open("margins");
    expect(parseFloat(placed(container).width)).toBeCloseTo((100 * 600) / (600 + 20 * MM));
    await user.click(screen.getByRole("radio", { name: "Thu nhỏ nội dung" }));
    for (const side of ["Trên (mm)", "Dưới (mm)", "Phải (mm)", "Trái (mm)"]) await fill(side, "0");
    await press("Thêm lề");
    expect(screen.getByRole("alert")).toHaveTextContent("ít nhất một lề lớn hơn 0");
    expect(job.run).not.toHaveBeenCalled();
    await fill("Trái (mm)", "25.4");
    await press("Thêm lề");
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "shrink", margins: { top: 0, right: 0, bottom: 0, left: expect.closeTo(72, 5) } }),
    );
  });
});
