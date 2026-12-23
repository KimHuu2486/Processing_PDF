import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LARGE_FILE_BYTES } from "../../pdf/validation";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import SplitTool from "./Tool";

const mocks = vi.hoisted(() => ({ selectPdf: vi.fn() }));
const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: mocks.selectPdf }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

describe("SplitTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectPdf.mockResolvedValue({
      file: new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
      pageCount: 5,
    });
  });

  it("uploads a PDF and creates an inclusive page-range job", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    const file = new File(["pdf"], "bao-cao.pdf", {
      type: "application/pdf",
    });
    const input = container.querySelector('input[type="file"]');

    await user.upload(input as HTMLInputElement, file);
    await screen.findByText("5 trang, 3 B");

    const start = screen.getByRole("spinbutton", { name: "Từ trang" });
    const end = screen.getByRole("spinbutton", { name: "Đến trang" });
    await user.clear(start);
    await user.type(start, "2");
    await user.clear(end);
    await user.type(end, "4");
    expect(
      screen.getByRole("textbox", { name: "Tên tệp" }),
    ).toHaveValue("bao-cao_pages_2-4");
    await user.click(
      screen.getByRole("button", { name: "Tách PDF" }),
    );

    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "bao-cao.pdf", blob: expect.any(File) }),
      range: { start: 2, end: 4 },
      outputName: "bao-cao_pages_2-4.pdf",
    });
  });

  it("shows inline validation and keeps inputs when the range is invalid", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    const input = container.querySelector('input[type="file"]');
    await user.upload(
      input as HTMLInputElement,
      new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
    );
    await screen.findByText("5 trang, 3 B");

    const start = screen.getByRole("spinbutton", { name: "Từ trang" });
    const end = screen.getByRole("spinbutton", { name: "Đến trang" });
    await user.clear(start);
    await user.type(start, "5");
    await user.clear(end);
    await user.type(end, "2");
    await user.click(
      screen.getByRole("button", { name: "Tách PDF" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nhập trang từ 1 đến 5",
    );
    expect(start).toHaveValue("5");
    expect(end).toHaveValue("2");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("does not run with a page number the file does not have", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
    );
    const end = await screen.findByRole("spinbutton", { name: "Đến trang" });
    await user.clear(end);
    await user.type(end, "9");
    await user.click(screen.getByRole("button", { name: "Tách PDF" }));
    expect(job.run).not.toHaveBeenCalled();

    await user.clear(end);
    await user.type(end, "3");
    await user.click(screen.getByRole("button", { name: "Tách PDF" }));
    expect(job.run).toHaveBeenCalledWith(
      expect.objectContaining({ range: { start: 1, end: 3 } }),
    );
  });

  it("returns to the file picker when the file is removed", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
    );
    await screen.findByText("5 trang, 3 B");
    await user.click(screen.getByRole("button", { name: /bao-cao\.pdf/ }));
    expect(await screen.findByRole("button", { name: "Chọn tệp" })).toBeVisible();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("asks before parsing a PDF over 50 MiB", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    const file = new File(["pdf"], "rat-lon.pdf", {
      type: "application/pdf",
    });
    Object.defineProperty(file, "size", {
      configurable: true,
      value: LARGE_FILE_BYTES + 1,
    });

    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      file,
    );

    expect(mocks.selectPdf).not.toHaveBeenCalled();
    expect(
      screen.getByRole("alertdialog", {
        name: "Tệp lớn có thể làm trình duyệt chậm",
      }),
    ).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Vẫn tiếp tục" }),
    );
    await waitFor(() => expect(mocks.selectPdf).toHaveBeenCalledWith(file, expect.any(AbortSignal)));
  });
});
