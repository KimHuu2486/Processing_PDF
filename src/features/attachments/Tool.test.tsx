import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { invalidInput } from "../../pdf/validation";
import type { JobOutput } from "../../platform/job";
import { idleJob } from "../../test/job";
import { readingRunner } from "../../test/readingRunner";
import { renderUi } from "../../test/renderUi";
import { message } from "./operation";
import AttachmentsTool from "./Tool";

const job = idleJob();
const reading = vi.hoisted(() => ({ read: vi.fn() }));
const file = new File(["pdf"], "ho-so.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../../platform/instance", () => readingRunner(() => reading.read() as Promise<JobOutput>));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<AttachmentsTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByRole("heading", { name: "Tệp có trong PDF" });
  return { user, container };
}
const attached = (name: string) => ({ name, mimeType: "application/octet-stream", blob: new Blob(["x"]) });

describe("AttachmentsTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers each attachment and says when some are damaged", async () => {
    reading.read.mockResolvedValue({
      files: [attached("a.csv"), attached("b.txt")],
      warnings: [message("attachments.warning.damaged", { count: 1 })],
    });
    await open();
    expect(await screen.findByRole("link", { name: "Lưu a.csv" })).toHaveAttribute("download", "a.csv");
    expect(screen.getByRole("button", { name: "Lưu tất cả (ZIP)" })).toBeInTheDocument();
    expect(screen.getByText(/Không lấy được 1 tệp đính kèm/)).toBeInTheDocument();
  });

  it("adds files to a document that has none, which is no error", async () => {
    reading.read.mockRejectedValue(invalidInput(message("attachments.error.none")));
    const { user, container } = await open();
    expect(await screen.findByText("Tệp PDF này không có tệp đính kèm.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đính kèm vào PDF" })).not.toBeInTheDocument();
    await user.upload(container.querySelector("input")!, new File(["1"], "bang.xlsx"));
    await user.click(screen.getByRole("button", { name: "Đính kèm vào PDF" }));
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [expect.objectContaining({ name: "bang.xlsx" })],
        outputName: "ho-so_attached.pdf",
      }),
    );
  });
});
