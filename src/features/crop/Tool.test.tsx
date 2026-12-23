import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import CropTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 3 }),
}));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});

async function open() {
  const user = userEvent.setup();
  const { container } = render(<CropTool />);
  await user.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  return { user, frame: await screen.findByRole("group", { name: /Khung vùng PDF/ }) };
}

describe("CropTool", () => {
  it("lets a touch scroll the page until there is a frame to move", async () => {
    const { frame } = await open();
    expect(frame.closest(".touch-none")).toBeNull();
    expect(screen.getByRole("button", { name: /south-east/ })).toHaveClass("touch-none");

    fireEvent.change(screen.getByRole("spinbutton", { name: "Trên" }), { target: { value: "20" } });
    expect(frame).toHaveClass("touch-none");
  });

  it("sends the same crop for every page", async () => {
    const { user } = await open();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Trái" }), { target: { value: "10" } });
    await user.click(screen.getByRole("radio", { name: "Tất cả 3 trang theo cùng tỷ lệ" }));
    await user.click(screen.getByRole("button", { name: "Áp dụng CropBox" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: [0, 1, 2],
      crop: { left: 0.1, top: 0, right: 0, bottom: 0 },
      outputName: "a_cropped.pdf",
    });
  });
});
