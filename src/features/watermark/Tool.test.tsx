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

describe("WatermarkTool", () => {
  it("puts a slanted text on every page with one press", async () => {
    const { container, press } = await open();
    await vi.waitFor(() => expect(container.querySelector("svg text")).toHaveTextContent("BẢN NHÁP"));
    expect(container.querySelectorAll("svg use")).toHaveLength(1);
    await press("Thêm hình mờ");
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: undefined,
      outputName: "a_watermarked.pdf",
      mark: { kind: "text", text: "BẢN NHÁP", fontSize: 64, color: [expect.closeTo(0.776, 2), expect.closeTo(0.157, 2), expect.closeTo(0.157, 2)] },
      placement: { kind: "single", position: "center", margin: expect.closeTo(28.35, 2) },
      rotation: 45,
      opacity: 0.3,
      layer: "over",
    });
  });

  it("repeats the mark on chosen pages, under the content", async () => {
    const { user, container, choose, press, fill } = await open();
    await choose(/Vị trí/, "Lặp kín trang");
    expect(container.querySelectorAll("svg use").length).toBeGreaterThan(1);
    await press("Thêm tùy chọn");
    await user.click(screen.getByRole("radio", { name: "Dưới nội dung" }));
    expect(screen.getByText(/sẽ che phần nằm dưới/)).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Trang áp dụng" }), "2-3");
    expect(container.querySelector("svg use")).toBeNull();
    expect(screen.getByText("Trang này không thay đổi.")).toBeInTheDocument();
    await fill("Xem trước trang", "2");
    expect(container.querySelector("svg use")).not.toBeNull();
    await press("Thêm hình mờ");
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ pageIndices: [1, 2], layer: "under", placement: { kind: "tile", gap: expect.closeTo(70.87, 2) } }),
    );
  });

  it("asks for a text and for an image before it runs", async () => {
    const { user, press } = await open();
    await user.clear(screen.getByRole("textbox", { name: "Chữ trên trang" }));
    await press("Thêm hình mờ");
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập chữ cần đặt lên trang.");
    await user.click(screen.getByRole("radio", { name: "Ảnh hoặc logo" }));
    await press("Thêm hình mờ");
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn một ảnh trước.");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("fills the page with a color in the background mode", async () => {
    const { container, press, fill } = await open("background");
    await vi.waitFor(() => expect(container.querySelector("svg rect")).toHaveAttribute("fill", "#fff3c4"));
    await fill("Độ đậm (%)", "50");
    await press("Thêm nền");
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: undefined,
      outputName: "a_background.pdf",
      background: { kind: "color", color: [1, expect.closeTo(0.953, 2), expect.closeTo(0.769, 2)] },
      opacity: 0.5,
    });
  });
});
