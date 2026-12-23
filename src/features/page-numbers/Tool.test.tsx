import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import PageNumbersTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({
  selectPdf: async (file: File) => ({ file, pageCount: 5 }),
}));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<PageNumbersTool />);
  await user.upload(
    container.querySelector('input[type="file"]') as HTMLInputElement,
    new File(["pdf"], "a.pdf", { type: "application/pdf" }),
  );
  await screen.findByRole("spinbutton", { name: "Từ trang" });
  const fill = async (name: string, value: string) => {
    const field = screen.getByRole("spinbutton", { name });
    await user.clear(field);
    await user.type(field, value);
  };
  return { user, container, fill };
}

describe("PageNumbersTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the number of the previewed page where the result will have it", async () => {
    const { container, fill } = await open();
    await vi.waitFor(() => expect(container.querySelector("svg text")).toHaveTextContent("1"));
    const number = () => container.querySelector("svg text");
    expect(number()).toHaveAttribute("x", "300");
    expect(number()).toHaveAttribute("font-size", "12");

    await fill("Từ trang", "2");
    expect(number()).toBeNull();
    expect(screen.getByText("Trang này không có số.")).toBeInTheDocument();

    await fill("Số bắt đầu", "7");
    await fill("Xem trước trang", "3");
    expect(number()).toHaveTextContent("8");
  });

  it("sends the settings, with the margin in points", async () => {
    const { user, fill } = await open();
    await fill("Từ trang", "2");
    await fill("Đến trang", "4");
    await fill("Lề (mm)", "10");
    await user.click(screen.getByRole("button", { name: /Vị trí/ }));
    await user.click(await screen.findByRole("option", { name: "Trên phải" }));
    await user.click(screen.getByRole("button", { name: "Thêm số trang" }));
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }),
      range: { start: 2, end: 4 },
      startNumber: 1,
      position: "top-right",
      fontSize: 12,
      margin: expect.closeTo(28.35, 2),
      outputName: "a_numbered.pdf",
    });
  });

  it("does not run while a field holds a value that is not accepted", async () => {
    const { user, fill } = await open();
    await fill("Cỡ chữ (pt)", "99");
    await user.click(screen.getByRole("button", { name: "Thêm số trang" }));
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });
});
