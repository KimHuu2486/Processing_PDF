import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DocumentDetails } from "../../pdf/metadata";
import { idleJob } from "../../test/job";
import { dataOf, readingRunner } from "../../test/readingRunner";
import { renderUi } from "../../test/renderUi";
import MetadataTool from "./Tool";

const details: DocumentDetails = {
  title: "Báo cáo", author: "An", creationDate: "nonsense", custom: [{ key: "Phòng", value: "Kế toán" }],
  pdfVersion: "1.7", fileSize: 2048, pageCount: 5,
  pageSizes: [595.28, 300, 200, 100, 50].map((width) => ({ width, height: 841.89, count: 1 })),
  hasForm: true, hasAttachments: false, isTagged: false,
};
const jobs = vi.hoisted(() => ({ byId: {} as Record<string, ReturnType<typeof idleJob>> }));
const file = new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({
  useJob: ({ local }: { local: { id: string } }) => (jobs.byId[local.id] ??= idleJob()),
}));
vi.mock("../../platform/instance", () => readingRunner(async () => dataOf(details)));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<MetadataTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByRole("textbox", { name: "Tiêu đề" });
  return user;
}

describe("MetadataTool", () => {
  beforeEach(() => {
    jobs.byId = {};
  });

  it("shows what cannot be changed", async () => {
    await open();
    expect(screen.getByText("210 × 297 mm (1 trang)")).toBeInTheDocument();
    expect(screen.getByText("và 2 khổ khác")).toBeInTheDocument();
    expect(screen.getByText("Kế toán")).toBeInTheDocument();
    expect(screen.getAllByText("Không ghi")).toHaveLength(2);
  });

  it("saves only what was changed", async () => {
    const user = await open();
    const save = screen.getByRole("button", { name: "Lưu thông tin" });
    const title = screen.getByRole("textbox", { name: "Tiêu đề" });
    await user.type(title, "!");
    await user.type(title, "{Backspace}");
    await user.click(save);
    expect(screen.getByRole("alert")).toHaveTextContent("Hãy sửa ít nhất một thông tin.");
    await user.clear(screen.getByRole("textbox", { name: "Tác giả" }));
    await user.click(save);
    expect(jobs.byId["edit-metadata"].run).toHaveBeenCalledWith(
      expect.objectContaining({ details: { author: "" }, outputName: "bao-cao_details.pdf" }),
    );
  });

  it("removes everything with one button", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Xóa tất cả thông tin" }));
    expect(jobs.byId["clear-metadata"].run).toHaveBeenCalledOnce();
    expect(jobs.byId["edit-metadata"].run).not.toHaveBeenCalled();
  });
});
