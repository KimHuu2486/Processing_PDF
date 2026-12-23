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

describe("ExtractPagesTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves the selected pages in the order of the file", async () => {
    await open();
    await press("Lưu trang");
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn ít nhất một trang để trích.");
    await userEvent.click(tile(3));
    await userEvent.click(tile(1));
    await press("Lưu 2 trang");
    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: [0, 2],
      outputName: "a_extracted.pdf",
    });
  });

  it("selects pages by typing them", async () => {
    await open();
    await press("Chọn trang");
    await userEvent.type(await screen.findByRole("textbox", { name: "Chọn trang" }), "2-");
    await press("Xong");
    await press("Lưu 3 trang");
    expect(job.run.mock.calls[0][0].pageIndices).toEqual([1, 2, 3]);
  });
});
