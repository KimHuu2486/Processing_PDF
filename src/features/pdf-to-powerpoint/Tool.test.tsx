import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PdfToPowerPointTool from "./Tool";

const job = idleJob();
const file = new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

describe("PdfToPowerPointTool", () => {
  it("says that slides are pictures before a file is chosen, and converts the chosen pages", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<PdfToPowerPointTool />);
    expect(screen.getByText(/Chữ trên slide không sửa được/)).toBeInTheDocument();
    await user.upload(container.querySelector("input")!, file);
    await user.click(await screen.findByRole("button", { name: "Thêm tùy chọn" }));
    await user.type(screen.getByRole("textbox", { name: "Trang" }), "1, 3-4");
    await user.click(screen.getByRole("radio", { name: "Cao, tệp lớn hơn" }));
    await user.click(screen.getByRole("button", { name: "Chuyển sang PowerPoint" }));
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ pages: [0, 2, 3], dpi: 250 }));
  });
});
