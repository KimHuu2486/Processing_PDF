import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import Tool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 4 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => ({
  usePdfDocument: () => ({ document: {}, loading: false, error: null }),
}));

const tile = (position: number) => screen.getByRole("option", { name: new RegExp(`^Trang ${position} trên`) });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

async function open() {
  const { container } = renderUi(<Tool />);
  await userEvent.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  await screen.findByRole("listbox");
}

describe("RotateTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("turns every page when none is selected", async () => {
    await open();
    await press("Lưu PDF");
    expect(screen.getByRole("alert")).toHaveTextContent("Xoay ít nhất một trang trước khi lưu.");
    await press("Xoay phải");
    await press("Lưu PDF");
    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pages: [0, 1, 2, 3].map((pageIndex) => ({ pageIndex, rotation: 90 })),
      outputName: "a_rotated.pdf",
    });
  });

  it("turns the selected pages either way, leaves out pages turned back, and can undo", async () => {
    await open();
    await userEvent.click(tile(1));
    await userEvent.click(tile(2));
    await press("Xoay trái");
    await userEvent.click(tile(1));
    await press("Xoay phải");
    await press("Lưu PDF");
    expect(job.run.mock.calls[0][0].pages).toEqual([{ pageIndex: 0, rotation: 270 }]);
    await press("Hoàn tác");
    await press("Lưu PDF");
    expect(job.run.mock.calls[1][0].pages).toHaveLength(2);
  });
});
