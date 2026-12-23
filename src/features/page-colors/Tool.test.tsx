import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PageColorsTool from "./Tool";

const job = idleJob();
const used = vi.hoisted(() => ({ execution: vi.fn() }));
const file = new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../shared/usePreparedOperations", () => ({ usePreparedOperations: () => {} }));
vi.mock("../../platform/useJob", () => ({
  useJob: (execution: { local: { id: string } }) => {
    used.execution(execution.local.id);
    return job;
  },
}));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/PagePreview", () => ({ PagePreview: () => null }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<PageColorsTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByText(/5 trang/);
  return user;
}

describe("PageColorsTool", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    window.location.hash = "";
  });

  it("turns every page gray by default and inverts chosen pages", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Đổi màu trang" }));
    expect(used.execution).toHaveBeenLastCalledWith("grayscale");
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ pages: undefined, outputName: "bao-cao_gray.pdf" }),
    );

    await user.click(screen.getByRole("radio", { name: "Đảo màu" }));
    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    await user.type(screen.getByRole("textbox", { name: "Trang" }), "2-3");
    await user.click(screen.getByRole("button", { name: "Đổi màu trang" }));
    expect(used.execution).toHaveBeenLastCalledWith("invert");
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ pages: [1, 2], outputName: "bao-cao_inverted.pdf" }),
    );
  });

  it("does not run with pages that the file does not have", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    await user.type(screen.getByRole("textbox", { name: "Trang" }), "9");
    await user.click(screen.getByRole("button", { name: "Đổi màu trang" }));
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Kiểm tra lại ô Trang");
  });

  it("opens in the mode of the address", async () => {
    window.location.hash = "#/page-colors?mode=invert";
    await open();
    expect(screen.getByRole("radio", { name: "Đảo màu" })).toBeChecked();
  });
});
