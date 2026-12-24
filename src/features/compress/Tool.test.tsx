import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { serverError } from "../../platform/serverErrors";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import CompressTool from "./Tool";

let job = idleJob();
const server = vi.hoisted(() => ({ isConfigured: false, prewarm: vi.fn(), leave: vi.fn() }));
const localOnly = vi.hoisted(() => ({ state: "off" }));
let pageCount = 5;
vi.mock("../../platform/instance", async (original) => ({ ...(await original<object>()), serverTransport: server }));
vi.mock("../../app/localOnly", async (original) => ({
  ...(await original<object>()),
  useLocalOnly: () => localOnly.state,
}));
const file = new File(["x".repeat(4096)], "bao-cao.pdf", { type: "application/pdf" });
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async () => ({ file, pageCount }) }));
vi.mock("../shared/PdfRowThumbnail", () => ({ PdfRowThumbnail: () => null }));

const result = (size: number) => ({
  status: "done" as const,
  files: [{ name: "a.pdf", mimeType: "application/pdf", size, url: "blob:a", blob: new Blob(["x"]) }],
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<CompressTool />);
  await user.upload(container.querySelector("input")!, file);
  await screen.findByText(new RegExp(`${pageCount} trang`));
  return user;
}

describe("CompressTool", () => {
  beforeEach(() => {
    job = idleJob();
    pageCount = 5;
    window.location.hash = "";
    localOnly.state = "off";
    server.isConfigured = false;
    server.prewarm.mockReset().mockReturnValue(server.leave);
    server.leave.mockReset();
  });

  it("runs with the medium level unless another one is chosen", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Giảm dung lượng" }));
    expect(job.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: "balanced", outputName: "bao-cao_compressed.pdf" }),
    );
    await user.click(screen.getByRole("radio", { name: "Mạnh" }));
    expect(screen.getByText(/ảnh mờ đi khi phóng to/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Giảm dung lượng" }));
    expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ level: "strong" }));
  });

  it("tells how much smaller the file is", async () => {
    job = idleJob(result(1024));
    await open();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/Giảm từ 4\sKB xuống 1\sKB, bớt 75%/);
  });

  it("does not claim a saving when the original was kept", async () => {
    job = idleJob(result(4096));
    await open();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Không giảm thêm được");
  });

  describe("with a server", () => {
    const useServer = () => screen.queryByRole("checkbox", { name: "Dùng máy chủ" });
    const forWeb = () => screen.queryByRole("checkbox", { name: "Mở nhanh khi xem trên web" });
    const submit = (name = "Giảm dung lượng") => screen.getByRole("button", { name });

    beforeEach(() => {
      server.isConfigured = true;
    });

    it("offers it only where it can be used", async () => {
      server.isConfigured = false;
      await open();
      expect(useServer()).toBeNull();
      expect(forWeb()).toBeNull();
    });

    it("does not offer it in Local-only Mode", async () => {
      localOnly.state = "on";
      window.location.hash = "#/compress?web=1";
      const user = await open();
      expect(useServer()).toBeNull();
      expect(forWeb()).toBeNull();
      await user.click(submit());
      expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ useServer: false, forWeb: false }));
      expect(server.prewarm).not.toHaveBeenCalled();
    });

    it("stays in the browser until the user chooses the server", async () => {
      const user = await open();
      expect(server.prewarm).not.toHaveBeenCalled();
      await user.click(submit());
      expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ useServer: false }));

      await user.click(useServer()!);
      expect(server.prewarm).toHaveBeenCalledOnce();
      await user.click(submit());
      expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ useServer: true, level: "balanced" }));

      await user.click(useServer()!);
      expect(server.leave).toHaveBeenCalledOnce();
    });

    it("treats the fast web view as a job of its own", async () => {
      window.location.hash = "#/compress?web=1";
      const user = await open();
      expect(forWeb()).toBeChecked();
      expect(useServer()).toBeNull();
      expect(screen.queryByRole("radio")).toBeNull();
      expect(screen.getByText(/Không giảm dung lượng/)).toBeInTheDocument();
      await user.click(submit("Sắp xếp để mở nhanh"));
      expect(job.run).toHaveBeenLastCalledWith(
        expect.objectContaining({ forWeb: true, outputName: "bao-cao_web.pdf" }),
      );
    });

    it("explains why a long file cannot go to the server", async () => {
      pageCount = 101;
      window.location.hash = "#/compress?web=1";
      const user = await open();
      expect(useServer()).toBeDisabled();
      expect(forWeb()).toBeDisabled();
      expect(screen.getByText(/tối đa 20 MB và 100 trang/)).toBeInTheDocument();
      await user.click(submit());
      expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ useServer: false, forWeb: false }));
    });

    it("does the job here when the server fails", async () => {
      job = idleJob({ status: "error", error: serverError("queue-full").info });
      const user = await open();
      expect(screen.queryByRole("button", { name: "Xử lý trên máy này" })).toBeNull();
      await user.click(useServer()!);
      await user.click(screen.getByRole("button", { name: "Xử lý trên máy này" }));
      expect(job.run).toHaveBeenLastCalledWith(expect.objectContaining({ useServer: false }));
      expect(useServer()).not.toBeChecked();
    });
  });
});
