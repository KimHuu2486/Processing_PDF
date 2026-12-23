import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import FlattenTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 3 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<FlattenTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("button", { name: "Cố định nội dung" });
  return user;
}

describe("FlattenTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("turns fields and notes into page content at the press of one button", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Cố định nội dung" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }), fields: true, annotations: true, outputName: "a_flattened.pdf",
    });
  });

  it("leaves the other kind as it is", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Chỉ ghi chú" }));
    await user.click(screen.getByRole("button", { name: "Cố định nội dung" }));
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ fields: false, annotations: true }));
  });

  it("says before it runs that fields can no longer be filled in", async () => {
    await open();
    expect(screen.getByText(/không điền hay sửa các ô và ghi chú được nữa/)).toBeVisible();
  });
});
