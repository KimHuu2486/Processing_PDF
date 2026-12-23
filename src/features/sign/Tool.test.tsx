import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import SignTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 3 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { numPages: 3, getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});
vi.mock("../shared/editor/pageText", () => ({
  PAGE_TEXT_FAMILY: "Text",
  loadPageTextFont: async () => {},
  measurePageText: (text: string, size: number) => text.length * size * 0.5,
}));
const ink = vi.hoisted(() => ({
  drawn: vi.fn(async () => ({ blob: new Blob(["drawn"], { type: "image/png" }), width: 300, height: 100 })),
  typed: vi.fn(async () => ({ blob: new Blob(["typed"], { type: "image/png" }), width: 400, height: 100 })),
  picture: vi.fn(async (): Promise<unknown> => ({ blob: new Blob(["picture"], { type: "image/png" }), width: 200, height: 100 })),
}));
vi.mock("./ink", async (original) => ({
  ...(await original<object>()),
  loadSignatureFont: async () => {}, renderStrokes: ink.drawn, renderTyped: ink.typed, renderPicture: ink.picture,
}));

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<SignTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("radio", { name: "Chữ ký" });
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
const place = async (user: User) => {
  await user.click(screen.getByRole("button", { name: "Đặt lên trang" }));
  await act(async () => {});
};
async function typeSignature(user: User, name = "Trần Ánh") {
  await user.click(screen.getByRole("radio", { name: "Chữ ký" }));
  await user.click(screen.getByRole("radio", { name: "Gõ" }));
  await user.type(screen.getByRole("textbox", { name: "Họ tên" }), name);
}
const submit = (user: User) => user.click(screen.getByRole("button", { name: "Ký PDF" }));
const lastInput = () => job.run.mock.lastCall![0];

describe("SignTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("says before a file is chosen that this is a picture", () => {
    renderUi(<SignTool />);
    expect(screen.getByText("Đây là hình chữ ký, không phải chữ ký số.")).toBeVisible();
  });

  it("places a typed signature and signs", async () => {
    const user = await open();
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn Chữ ký để tạo chữ ký và đặt lên trang.");
    await typeSignature(user);
    await place(user);
    expect(ink.typed).toHaveBeenCalledWith("Trần Ánh", "black");
    expect(screen.queryByRole("dialog")).toBeNull();
    await submit(user);
    expect(lastInput()).toMatchObject({
      file: { name: "a.pdf" }, outputName: "a_signed.pdf",
      marks: [{ kind: "image", image: 0, pageIndex: 0, x: 210, y: 377.5, width: 180, height: 45 }],
    });
    expect(lastInput().images).toHaveLength(1);
    expect(localStorage.getItem("pdf-tools.signatures")).toBeNull();
  });

  it("places what was drawn, and asks for a drawing first", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Chữ ký" }));
    await place(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Vẽ chữ ký vào khung trước.");
    const pad = screen.getByRole("img", { name: "Khung vẽ chữ ký" });
    fireEvent.pointerDown(pad, { button: 0, pointerId: 1, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(pad, { pointerId: 1, clientX: 40, clientY: 20 });
    fireEvent.pointerUp(pad, { pointerId: 1 });
    await place(user);
    expect(ink.drawn).toHaveBeenCalledWith([[{ x: 5, y: 5 }, { x: 40, y: 20 }]], "black");
    expect(screen.getByRole("button", { name: "Chữ ký 1" })).toBeInTheDocument();
  });

  it("puts one signature on every page and stores its picture once", async () => {
    const user = await open();
    await typeSignature(user);
    await place(user);
    await user.click(screen.getByRole("button", { name: "Thêm vào mọi trang" }));
    await act(async () => {});
    // Asking twice adds nothing.
    await user.click(screen.getByRole("button", { name: "Thêm vào mọi trang" }));
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Chữ ký 1" })).toHaveAttribute("aria-pressed", "true");
    await submit(user);
    expect(lastInput().images).toHaveLength(1);
    expect(lastInput().marks.map(({ pageIndex }: { pageIndex: number }) => pageIndex)).toEqual([0, 1, 2]);
  });

  it("uses a signature of this file again without making it anew", async () => {
    const user = await open();
    await typeSignature(user);
    await place(user);
    await user.click(screen.getByRole("radio", { name: "Chữ ký" }));
    await user.click(screen.getByRole("button", { name: "Dùng lại chữ ký 1" }));
    await submit(user);
    expect(lastInput().images).toHaveLength(1);
    expect(lastInput().marks).toHaveLength(2);
  });

  it("saves a signature only when asked, and deletes it", async () => {
    const user = await open();
    await typeSignature(user);
    await user.click(screen.getByRole("checkbox", { name: "Lưu chữ ký này trên máy này" }));
    await place(user);
    await vi.waitFor(() => expect(localStorage.getItem("pdf-tools.signatures")).not.toBeNull());
    await user.click(screen.getByRole("radio", { name: "Ký tắt" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Dùng chữ ký đã lưu 1" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Xóa chữ ký đã lưu 1" }));
    expect(localStorage.getItem("pdf-tools.signatures")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Dùng chữ ký đã lưu 1" })).toBeNull();
  });

  it("explains a picture that cannot be read", async () => {
    ink.picture.mockRejectedValueOnce(new Error("no picture"));
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Chữ ký" }));
    await user.click(screen.getByRole("radio", { name: "Ảnh" }));
    const input = screen.getByRole("dialog").querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "x.png", { type: "image/png" })] } });
    expect(await screen.findByText(/Không đọc được ảnh này/)).toBeInTheDocument();
  });

  it("adds a date and text that can be changed", async () => {
    const user = await open();
    await user.click(screen.getByRole("radio", { name: "Ngày" }));
    const field = await screen.findByRole("textbox", { name: "Nội dung" });
    expect(field).toHaveValue(new Intl.DateTimeFormat("vi", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date()));
    await user.clear(field);
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent(/ô chữ còn trống/);
    await user.type(field, "Hà Nội");
    await submit(user);
    expect(lastInput().marks).toEqual([
      expect.objectContaining({ kind: "text", text: "Hà Nội", color: [0, 0, 0], width: expect.closeTo(36), height: expect.closeTo(16.2) }),
    ]);
  });
});
