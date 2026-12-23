import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PdfToTextTool from "./Tool";

let job = idleJob();
const file = new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount: 5 }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

const done = (text: string) => {
  const blob = new Blob([text]);
  // jsdom's Blob has no text().
  Object.defineProperty(blob, "text", { value: async () => text });
  return idleJob({
    status: "done",
    files: [{ name: "a.txt", mimeType: "text/plain", size: blob.size, url: "blob:a", blob }],
  });
};

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<PdfToTextTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByText(/5 trang/);
  return user;
}

describe("PdfToTextTool", () => {
  beforeEach(() => {
    job = idleJob();
  });

  it("separates pages with a blank line by default", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Lấy chữ" }));
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ pageSeparator: "blank-line", pages: undefined }),
    );
  });

  it("shows the text and copies all of it, also what is not shown", async () => {
    const text = `Xin chào\n${"x".repeat(30_000)}`;
    job = done(text);
    const user = await open();
    expect(await screen.findByRole("region", { name: "Chữ lấy được" })).toHaveTextContent(/^Xin chào/);
    expect(screen.getByText(/Chỉ hiện 20\.000 ký tự đầu/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sao chép tất cả" }));
    expect(await screen.findByText("Đã sao chép")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(text);
  });

  it("says when the browser refuses to copy", async () => {
    job = done("Xin chào");
    const user = await open();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    await user.click(await screen.findByRole("button", { name: "Sao chép tất cả" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Trình duyệt không cho sao chép");
  });
});
