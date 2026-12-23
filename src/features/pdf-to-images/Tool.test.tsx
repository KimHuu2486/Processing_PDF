import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PdfToImagesTool from "./Tool";

const job = idleJob();
const mocks = vi.hoisted(() => ({ execution: vi.fn(), canSaveWebp: vi.fn() }));
const file = new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({
  useJob: (execution: { local: { id: string } }) => {
    mocks.execution(execution.local.id);
    return job;
  },
}));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false },
  jobRunner: { start: vi.fn(), prepare: () => () => {} },
}));
vi.mock("./canSaveWebp", () => ({ canSaveWebp: mocks.canSaveWebp }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<PdfToImagesTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByText(/5 trang/);
  return user;
}

describe("PdfToImagesTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canSaveWebp.mockResolvedValue(true);
    window.location.hash = "";
  });

  it("saves every page as JPG unless asked otherwise", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Lưu thành ảnh" }));
    expect(mocks.execution).toHaveBeenLastCalledWith("pdf-to-images");
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ format: "jpg", dpi: 150, quality: 0.9, pages: undefined }),
    );
    await user.click(screen.getByRole("radio", { name: "PNG" }));
    await user.click(screen.getByRole("button", { name: "Thêm tùy chọn" }));
    expect(screen.queryByRole("radiogroup", { name: "Chất lượng ảnh" })).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Trang" }), "2");
    await user.click(screen.getByRole("button", { name: "Lưu thành ảnh" }));
    expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ format: "png", pages: [1] }));
  });

  it("takes the images out of the file in the other mode", async () => {
    window.location.hash = "#/pdf-to-images?mode=embedded";
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Lấy ảnh" }));
    expect(mocks.execution).toHaveBeenLastCalledWith("extract-images");
    expect(screen.queryByRole("radiogroup", { name: "Loại ảnh" })).not.toBeInTheDocument();
  });

  it("does not offer WebP where the browser cannot save it", async () => {
    mocks.canSaveWebp.mockResolvedValue(false);
    window.location.hash = "#/pdf-to-images?format=webp";
    await open();
    await waitFor(() => expect(screen.queryByRole("radio", { name: "WebP" })).not.toBeInTheDocument());
    expect(screen.getByRole("radio", { name: "JPG" })).toBeChecked();
  });
});
