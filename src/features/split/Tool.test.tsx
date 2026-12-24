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
// The screen loads the ZIP operation ahead of time; jsdom has no workers.
vi.mock("../../platform/instance", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  jobRunner: { prepare: () => () => {} },
}));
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

  async function open() {
    const user = userEvent.setup();
    const { container } = renderUi(<SplitTool />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["pdf"], "bao-cao.pdf", { type: "application/pdf" }),
    );
    await screen.findByText("5 trang, 3 B");
    const submit = () => user.click(screen.getByRole("button", { name: "Tách PDF" }));
    const choose = (name: string) => user.click(screen.getByRole("radio", { name }));
    return { user, submit, choose };
  }
  const methodSent = () => job.run.mock.calls.at(-1)?.[0].method;

  it("splits into halves with one press", async () => {
    const { submit } = await open();
    expect(screen.getByRole("textbox", { name: "Khoảng trang" })).toHaveValue("1-3, 4-5");
    expect(screen.getByText("Kết quả: 2 tệp.")).toBeInTheDocument();
    await submit();
    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "bao-cao.pdf", blob: expect.any(File) }),
      method: { kind: "ranges", ranges: [{ start: 1, end: 3 }, { start: 4, end: 5 }] },
    });
  });

  it("explains ranges it cannot use and does not run with them", async () => {
    const { user, submit } = await open();
    const field = screen.getByRole("textbox", { name: "Khoảng trang" });
    await user.clear(field);
    await user.type(field, "2-9");
    expect(field).toBeInvalid();
    await submit();
    expect(screen.getAllByText(/Trang 9 không có trong tệp/).length).toBeGreaterThan(0);
    expect(job.run).not.toHaveBeenCalled();
    await user.clear(field);
    await user.type(field, "2-");
    await submit();
    expect(methodSent()).toEqual({ kind: "ranges", ranges: [{ start: 2, end: 5 }] });
  });

  it("offers single pages, equal parts, and odd or even pages", async () => {
    const { user, submit, choose } = await open();
    await choose("Từng trang");
    expect(screen.getByText("Kết quả: 5 tệp.")).toBeInTheDocument();
    await submit();
    expect(methodSent()).toEqual({ kind: "single" });

    await choose("Đều nhau");
    await user.click(screen.getByRole("button", { name: "Tăng Số trang mỗi tệp" }));
    await submit();
    expect(methodSent()).toEqual({ kind: "every", size: 3 });

    await choose("Chẵn và lẻ");
    await choose("Trang chẵn");
    await submit();
    expect(methodSent()).toEqual({ kind: "parity", pages: "even" });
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
    expect(await screen.findByRole("button", { name: "Chọn các tệp" })).toBeVisible();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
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
