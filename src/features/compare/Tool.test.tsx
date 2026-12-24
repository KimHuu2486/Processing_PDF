import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { dataOf } from "../../test/readingRunner";
import { renderUi } from "../../test/renderUi";
import type { ComparisonReport, PageComparison } from "./operation";
import CompareTool from "./Tool";

let job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false },
  jobRunner: { start: vi.fn(), prepare: () => () => {} },
}));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 2 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/PageView", () => ({ PageView: () => null }));

const pdf = (name: string) => new File([name], name, { type: "application/pdf" });
const same: PageComparison = { status: "same", text: [], regions: [], changedShare: 0 };

function finished(pages: PageComparison[]) {
  const report: ComparisonReport = { beforePages: 2, afterPages: 2, pages };
  const [file] = dataOf(report).files;
  return idleJob({ status: "done", files: [{ ...file, size: 1, url: "blob:data" }] });
}

async function open(...names: string[]) {
  const user = userEvent.setup();
  const { container } = renderUi(<CompareTool />);
  await user.upload(container.querySelector("input")!, names.map(pdf));
  await screen.findByText(/Bản cũ, 2 trang/);
  return user;
}

describe("CompareTool", () => {
  beforeEach(() => {
    job = idleJob();
  });

  it("compares the first file with the second, and the other way after a swap", async () => {
    const user = await open("a.pdf", "b.pdf");
    await user.click(screen.getByRole("button", { name: "Đưa b.pdf lên" }));
    await user.click(screen.getByRole("button", { name: "So sánh" }));
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({
        before: expect.objectContaining({ name: "b.pdf" }) as unknown,
        after: expect.objectContaining({ name: "a.pdf" }) as unknown,
        tolerance: 24,
      }),
    );
  });

  it("takes two files and says that others were left out", async () => {
    await open("a.pdf", "b.pdf", "c.pdf");
    expect(screen.queryByText("c.pdf")).not.toBeInTheDocument();
    expect(screen.getByText(/Các tệp khác chưa được thêm/)).toBeInTheDocument();
  });

  it("reports equal files without offering a file of data", async () => {
    job = finished([same, same]);
    await open("a.pdf", "b.pdf");
    expect(await screen.findByRole("heading", { name: "Hai tệp giống nhau" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Tải xuống" })).not.toBeInTheDocument();
  });

  it("shows changed words with labels that a screen reader speaks", async () => {
    const text = [{ kind: "removed", text: "100" }, { kind: "added", text: "250" }] as const;
    job = finished([same, { ...same, status: "changed", text }]);
    await open("a.pdf", "b.pdf");
    expect(await screen.findByRole("heading", { name: "1 trang khác nhau" })).toBeInTheDocument();
    expect(screen.getByRole("deletion")).toHaveTextContent("đã bỏ: 100");
    expect(screen.getByRole("insertion")).toHaveTextContent("đã thêm: 250");
  });

  it("starts over without a question once the pictures were downloaded", async () => {
    const page: PageComparison = { ...same, status: "changed" };
    const done = finished([page, same]);
    const picture = { name: "a_diff-1.png", mimeType: "image/png", blob: new Blob(), size: 1, url: "blob:picture" };
    job = { ...done, files: [...done.files, picture] };
    const user = await open("a.pdf", "b.pdf");
    await user.click(screen.getByRole("button", { name: "Làm tệp khác" }));
    await user.click(screen.getByRole("button", { name: "Hủy" }));
    await user.click(screen.getByRole("link", { name: "Tải xuống" }));
    await user.click(screen.getByRole("button", { name: "Làm tệp khác" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
