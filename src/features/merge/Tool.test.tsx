import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendFilesTo } from "../../app/openFiles";
import { LARGE_FILE_BYTES } from "../../pdf/validation";
import { JobError } from "../../platform/errors";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import MergeTool from "./Tool";

const job = idleJob();

const mocks = vi.hoisted(() => ({
  selectPdf: vi.fn(),
}));

vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: mocks.selectPdf }));

vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

describe("MergeTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectPdf.mockImplementation(async (file: File) => ({
      file,
      pageCount: 1,
    }));
  });

  it("asks before parsing cumulative input over 50 MiB", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<MergeTool />);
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

  it("parses multiple PDFs sequentially to limit peak memory", async () => {
    const user = userEvent.setup();
    let active = 0;
    let peak = 0;
    mocks.selectPdf.mockImplementation(async (file: File) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return { file, pageCount: 1 };
    });
    const { container } = renderUi(<MergeTool />);
    const files = [
      new File(["a"], "a.pdf", { type: "application/pdf" }),
      new File(["b"], "b.pdf", { type: "application/pdf" }),
    ];

    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      files,
    );

    await screen.findByText(/^2 tệp, 2 trang/);
    expect(peak).toBe(1);
  });

  it("adds valid siblings and names the rejected PDF in a mixed batch", async () => {
    mocks.selectPdf.mockImplementation(async (file: File) => {
      if (file.name === "broken.pdf") throw new JobError("corrupt-pdf");
      return { file, pageCount: 1 };
    });
    const user = userEvent.setup();
    const { container } = renderUi(<MergeTool />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [
      new File(["a"], "a.pdf", { type: "application/pdf" }),
      new File(["bad"], "broken.pdf", { type: "application/pdf" }),
      new File(["b"], "b.pdf", { type: "application/pdf" }),
    ]);
    expect(await screen.findByText(/^2 tệp, 2 trang/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("broken.pdf");
    await user.click(screen.getByRole("button", { name: "Gộp PDF" }));
    expect(job.run).toHaveBeenCalledWith({
      files: [
        expect.objectContaining({ name: "a.pdf", blob: expect.any(File) }),
        expect.objectContaining({ name: "b.pdf" }),
      ],
      outputName: "a_merged.pdf",
    });
  });

  it("asks for a second file instead of disabling the button", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<MergeTool />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["a"], "a.pdf", { type: "application/pdf" }),
    );
    await user.click(await screen.findByRole("button", { name: "Gộp PDF" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Thêm ít nhất một tệp nữa để gộp.");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("opens the files another screen sent, in the order the user gives them", async () => {
    const user = userEvent.setup();
    act(() =>
      sendFilesTo("merge", [
        new File(["a"], "a.pdf", { type: "application/pdf" }),
        new File(["b"], "b.pdf", { type: "application/pdf" }),
      ]),
    );
    renderUi(<MergeTool />);
    await user.click(await screen.findByRole("button", { name: "Đưa b.pdf lên" }));
    await user.click(screen.getByRole("button", { name: "Gộp PDF" }));
    expect(job.run.mock.calls[0][0]).toMatchObject({
      files: [{ name: "b.pdf" }, { name: "a.pdf" }],
      outputName: "b_merged.pdf",
    });
  });

  it("alternates pages and reads the chosen file from its end", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<MergeTool />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [
      new File(["a"], "truoc.pdf", { type: "application/pdf" }),
      new File(["b"], "sau.pdf", { type: "application/pdf" }),
    ]);
    await screen.findByText(/^2 tệp, 2 trang/);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Xen kẽ trang" }));
    await user.click(screen.getByRole("checkbox", { name: "sau.pdf" }));
    await user.click(screen.getByRole("button", { name: "Gộp PDF" }));
    expect(job.run).toHaveBeenCalledWith({
      sources: [
        { file: expect.objectContaining({ name: "truoc.pdf" }), reverse: false },
        { file: expect.objectContaining({ name: "sau.pdf" }), reverse: true },
      ],
      outputName: "truoc_merged.pdf",
    });
  });
});
