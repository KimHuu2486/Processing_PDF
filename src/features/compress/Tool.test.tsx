import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import CompressTool from "./Tool";

let job = idleJob();
const file = new File(["x".repeat(4096)], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

const result = (size: number) => ({
  status: "done" as const,
  files: [{ name: "a.pdf", mimeType: "application/pdf", size, url: "blob:a", blob: new Blob(["x"]) }],
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<CompressTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByText(/5 trang/);
  return user;
}

describe("CompressTool", () => {
  beforeEach(() => {
    job = idleJob();
  });

  it("runs with the medium level unless another one is chosen", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Giảm dung lượng" }));
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: "balanced", outputName: "bao-cao_compressed.pdf" }),
    );
    await user.click(screen.getByRole("radio", { name: "Mạnh" }));
    expect(screen.getByText(/ảnh mờ đi khi phóng to/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Giảm dung lượng" }));
    expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ level: "strong" }));
  });

  it("tells how much smaller the file is", async () => {
    job = idleJob(result(1024));
    await open();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Giảm từ 4\sKB xuống 1\sKB, bớt 75%/);
  });

  it("does not claim a saving when the original was kept", async () => {
    job = idleJob(result(4096));
    await open();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Không giảm thêm được");
  });
});
