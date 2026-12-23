import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LARGE_FILE_BYTES } from "../../pdf/validation";
import { idleJob } from "../../test/job";
import SplitTool from "./Tool";

const mocks = vi.hoisted(() => ({ selectPdf: vi.fn() }));
const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: mocks.selectPdf }));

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
    const { container } = render(<SplitTool />);
    const file = new File(["pdf"], "bao-cao.pdf", {
      type: "application/pdf",
    });
    const input = container.querySelector('input[type="file"]');

    await user.upload(input as HTMLInputElement, file);
    await screen.findByText("5 trang · 3 B");

    const start = screen.getByRole("spinbutton", { name: "Trang bắt đầu" });
    const end = screen.getByRole("spinbutton", { name: "Trang kết thúc" });
    await user.clear(start);
    await user.type(start, "2");
    await user.clear(end);
    await user.type(end, "4");
    expect(
      screen.getByRole("textbox", { name: "Tên file kết quả" }),
    ).toHaveValue("bao-cao_pages_2-4.pdf");
    await user.click(
      screen.getByRole("button", { name: "Tách khoảng trang" }),
    );

    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "bao-cao.pdf", blob: expect.any(File) }),
      range: { start: 2, end: 4 },
      outputName: "bao-cao_pages_2-4.pdf",
    });
  });

  it("shows inline validation and keeps inputs when the range is invalid", async () => {
    const user = userEvent.setup();
    const { container } = render(<SplitTool />);
    const input = container.querySelector('input[type="file"]');
    await user.upload(
      input as HTMLInputElement,
      new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
    );
    await screen.findByText("5 trang · 3 B");

    const start = screen.getByRole("spinbutton", { name: "Trang bắt đầu" });
    const end = screen.getByRole("spinbutton", { name: "Trang kết thúc" });
    await user.clear(start);
    await user.type(start, "5");
    await user.clear(end);
    await user.type(end, "2");
    await user.click(
      screen.getByRole("button", { name: "Tách khoảng trang" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Khoảng trang phải nằm trong 1–5",
    );
    expect(start).toHaveValue(5);
    expect(end).toHaveValue(2);
    expect(job.run).not.toHaveBeenCalled();
  });

  it("asks before parsing a PDF over 50 MiB", async () => {
    const user = userEvent.setup();
    const { container } = render(<SplitTool />);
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
