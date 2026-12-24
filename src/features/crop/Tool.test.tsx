import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import CropTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 3 }),
}));
vi.mock("../shared/pdfPreview", () => ({
  PdfPageCanvas: () => <canvas />,
  LazyPdfPageCanvas: () => <canvas />,
}));
vi.mock("../shared/usePdfDocument", () => {
  // 200 x 250 mm.
  const page = { getViewport: () => ({ width: 200 * (72 / 25.4), height: 250 * (72 / 25.4) }) };
  const document = { getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<CropTool />);
  await user.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  const frame = await screen.findByRole("group", { name: /^Khung giữ lại/ });
  const fill = async (name: string, value: string) => {
    const field = screen.getByRole("spinbutton", { name });
    await user.clear(field);
    await user.type(field, value);
  };
  return { user, frame, fill };
}

describe("CropTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("warns before a file is chosen that the hidden part stays in the file", () => {
    renderUi(<CropTool />);
    expect(screen.getByText(/Phần bị cắt chỉ được ẩn đi và vẫn có thể lấy lại/)).toBeVisible();
  });

  it("lets a touch scroll the page until there is a frame to move", async () => {
    const { frame, fill } = await open();
    expect(frame.closest(".touch-none")).toBeNull();
    expect(screen.getByRole("button", { name: "Góc dưới bên phải" })).toHaveClass("touch-none");
    await fill("Trên (mm)", "20");
    expect(frame).toHaveClass("touch-none");
  });

  it("sends the same proportions for every page", async () => {
    const { user, fill } = await open();
    await fill("Trái (mm)", "20");
    await user.click(screen.getByRole("radio", { name: "Mọi trang" }));
    await user.click(screen.getByRole("button", { name: "Cắt lề" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: [0, 1, 2],
      crop: { left: expect.closeTo(0.1), top: 0, right: 0, bottom: 0 },
      outputName: "a_cropped.pdf",
    });
  });

  it("crops only the page on screen by default", async () => {
    const { user, fill } = await open();
    await user.click(screen.getByRole("button", { name: "Trang sau" }));
    await fill("Dưới (mm)", "25");
    await user.click(screen.getByRole("button", { name: "Cắt lề" }));
    expect(job.run.mock.calls[0][0]).toMatchObject({
      pageIndices: [1],
      crop: { bottom: expect.closeTo(0.1) },
    });
  });

  it("asks for a frame instead of saving an unchanged page", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Cắt lề" }));
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Kéo một góc của khung hoặc nhập lề cần cắt.");
  });

  it("resizes from a corner and moves the frame with the arrow keys", async () => {
    const { user, frame } = await open();
    const corner = screen.getByRole("button", { name: "Góc trên bên trái" });
    fireEvent.keyDown(corner, { key: "ArrowRight", shiftKey: true });
    fireEvent.keyDown(corner, { key: "ArrowDown", shiftKey: true });
    fireEvent.keyDown(frame, { key: "ArrowLeft" });
    await user.click(screen.getByRole("button", { name: "Cắt lề" }));
    const { crop } = job.run.mock.calls[0][0];
    expect(crop.left).toBeCloseTo(0.04);
    expect(crop.right).toBeCloseTo(0.01);
    expect(crop.top).toBeCloseTo(0.05);
    expect(crop.bottom).toBe(0);
  });

  it("resets the frame", async () => {
    const { user, fill } = await open();
    await fill("Trên (mm)", "20");
    await user.click(screen.getByRole("button", { name: "Đặt lại khung" }));
    expect(screen.getByRole("spinbutton", { name: "Trên (mm)" })).toHaveValue("0");
  });
});
