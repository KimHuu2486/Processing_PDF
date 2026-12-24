import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JobError } from "../../platform/errors";
import { serverError } from "../../platform/serverErrors";
import type { JobView } from "../../platform/useJob";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import ExcelTool from "../excel-to-pdf/Tool";
import PdfaTool from "../pdf-to-pdfa/Tool";
import RepairTool from "../repair/Tool";
import WordTool from "../pdf-to-word/Tool";

let job = idleJob();
const mocks = vi.hoisted(() => ({ read: vi.fn(), prewarm: vi.fn(), leave: vi.fn() }));
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../../platform/instance", async (original) => ({
  ...(await original<object>()),
  serverTransport: { prewarm: mocks.prewarm },
}));
vi.mock("./pdfMetadata", () => ({ readPdfMetadata: mocks.read }));
vi.mock("./PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

const pdf = (name = "Báo cáo.pdf", size = 3) => {
  const file = new File(["pdf"], name, { type: "application/pdf" });
  if (size !== 3) Object.defineProperty(file, "size", { value: size });
  return file;
};
const user = userEvent.setup();
const pick = (container: HTMLElement, file: File) =>
  user.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, file);
const button = (name: string) => screen.findByRole("button", { name });
const setJob = (state: Partial<JobView>) => {
  job = idleJob(state);
};
const failed = (problem: Parameters<typeof serverError>[0]): Partial<JobView> => ({
  status: "error",
  error: serverError(problem).info,
});

describe("a tool on the server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    job = idleJob();
    mocks.read.mockResolvedValue({ pageCount: 5, encrypted: false });
    mocks.prewarm.mockReturnValue(mocks.leave);
  });

  it("wakes the server when a file is picked, not before, and says what will change", async () => {
    const { container, unmount } = renderUi(<WordTool />);
    expect(screen.getByText("Tệp PDF, tối đa 20 MB và 30 trang")).toBeInTheDocument();
    expect(mocks.prewarm).not.toHaveBeenCalled();
    await pick(container, pdf());
    await user.click(await button("Chuyển sang Word"));
    expect(screen.getByText(/không phải bản sao/)).toBeInTheDocument();
    expect(mocks.prewarm).toHaveBeenCalledOnce();
    expect(job.run).toHaveBeenCalledExactlyOnceWith({
      file: expect.objectContaining({ name: "Báo cáo.pdf" }),
      password: undefined,
      options: undefined,
      outputName: "Báo cáo.docx",
    });
    unmount();
    expect(mocks.leave).toHaveBeenCalledOnce();
  });

  it("refuses what the server would refuse, before anything is sent", async () => {
    mocks.read.mockResolvedValue({ pageCount: 31, encrypted: false });
    const { container } = renderUi(<WordTool />);
    await pick(container, pdf());
    expect(await screen.findByText(/Tài liệu có 31 trang/)).toBeInTheDocument();
    await pick(container, pdf("lon.pdf", 21 * 1024 * 1024));
    expect(await screen.findByText(/tối đa 20 MB\./)).toBeInTheDocument();
    expect(mocks.prewarm).not.toHaveBeenCalled();
  });

  it("asks for the password of a protected file", async () => {
    mocks.read.mockRejectedValue(new JobError("encrypted-pdf"));
    const { container } = renderUi(<WordTool />);
    await pick(container, pdf());
    await user.click(await button("Chuyển sang Word"));
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập mật khẩu");
    await user.type(screen.getByLabelText("Mật khẩu của tệp"), "bí mật");
    await user.click(await button("Chuyển sang Word"));
    expect(job.run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ password: "bí mật" }));
  });

  it("takes a damaged file as it is, and asks for a password when the server finds one", async () => {
    const { container, rerender } = renderUi(<RepairTool />);
    await pick(container, pdf());
    await button("Sửa tệp");
    expect(mocks.read).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Mật khẩu của tệp")).toBeNull();
    setJob(failed("encrypted-pdf"));
    rerender(<RepairTool />);
    await user.type(await screen.findByLabelText("Mật khẩu của tệp"), "x");
    setJob({});
    rerender(<RepairTool />);
    expect(screen.getByLabelText("Mật khẩu của tệp")).toHaveValue("x");
  });

  it("sends an option only when it is chosen", async () => {
    const { container } = renderUi(<ExcelTool />);
    await pick(container, new File(["x"], "Bảng.xlsx"));
    await user.click(await screen.findByRole("checkbox", { name: "Vừa chiều ngang một trang" }));
    await user.click(await button("Chuyển sang PDF"));
    expect(job.run).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ options: { fitToWidth: true }, outputName: "Bảng.pdf" }),
    );
  });

  it("offers pictures only after a file failed the PDF/A check", async () => {
    const { container, rerender } = renderUi(<PdfaTool />);
    await pick(container, pdf());
    await button("Chuyển sang PDF/A");
    expect(screen.queryByRole("button", { name: "Chuyển mỗi trang thành ảnh" })).toBeNull();
    setJob(failed("validation-failed"));
    rerender(<PdfaTool />);
    await user.click(await button("Chuyển mỗi trang thành ảnh"));
    await waitFor(() =>
      expect(job.run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ options: { asPictures: true } })),
    );
  });
});
