import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import Tool from "./Tool";

const job = idleJob();
/** The search finishes at once with this much ink on each page. */
const search = { ink: [0, 0, 0, 0], run: vi.fn() };
vi.mock("../../platform/useJob", async () => {
  const { useState } = await import("react");
  return {
    useJob({ local }: { local: { id: string } }) {
      const [finder, setFinder] = useState(() => idleJob());
      if (local.id !== "find-blank-pages") return job;
      const run = (input: unknown) => {
        search.run(input);
        setFinder(foundJob(search.ink));
      };
      return { ...finder, run };
    },
  };
});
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

const foundJob = (ink: number[]) =>
  idleJob({
    status: "done",
    files: [
      {
        name: "blank-pages.json",
        mimeType: "application/json",
        size: 1,
        url: "",
        blob: new Blob([JSON.stringify({ blank: [], ink })]),
      },
    ],
  });
const selectedCount = () => screen.queryAllByRole("option", { selected: true }).length;

describe("RemovePagesTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("removes the selected pages, but never all of them", async () => {
    await open();
    await press("Chọn tất cả");
    await press("Xóa 4 trang");
    expect(screen.getByRole("alert")).toHaveTextContent("Cần giữ lại ít nhất một trang.");
    await userEvent.click(tile(1));
    await press("Xóa 3 trang");
    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      pageIndices: [1, 2, 3],
      outputName: "a_removed.pdf",
    });
  });

  it("only suggests blank pages, and the user decides", async () => {
    search.ink = [0, 0.01, 0.0001, 0];
    await open();
    await press("Tìm trang trắng");
    await waitFor(() => expect(selectedCount()).toBe(2));
    expect(screen.getByText("Đã chọn 2 trang trắng. Kiểm tra lại trước khi xóa.")).toBeInTheDocument();
    expect(job.run).not.toHaveBeenCalled();
    await userEvent.click(tile(4));
    await press("Xóa 1 trang");
    expect(job.run.mock.calls[0][0].pageIndices).toEqual([0]);
  });

  it("can include pages that are almost blank", async () => {
    search.ink = [0, 0.01, 0.0001, 0.3];
    await open();
    await press("Tìm trang trắng");
    await waitFor(() => expect(selectedCount()).toBe(1));
    await userEvent.click(screen.getByRole("checkbox", { name: "Tìm cả trang gần như trắng" }));
    await waitFor(() => expect(selectedCount()).toBe(2));
  });

  it("says when nothing was found", async () => {
    search.ink = [1, 0.01, 0.2, 0.1];
    await open();
    expect(search.run).not.toHaveBeenCalled();
    await press("Tìm trang trắng");
    expect(search.run).toHaveBeenCalledWith({ file: expect.objectContaining({ name: "a.pdf" }) });
    expect(await screen.findByText("Không tìm thấy trang trắng.")).toBeInTheDocument();
    expect(selectedCount()).toBe(0);
  });
});
