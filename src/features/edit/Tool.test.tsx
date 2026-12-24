import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dataOutput } from "../../pdf/jobData";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { LinkReport } from "./operation";
import EditTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
const runner = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false }, jobRunner: { prepare: () => () => {}, start: runner.start },
}));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 3 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const viewport = { width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };
  const line = (str: string, y: number, turned = false) =>
    ({ str, dir: "ltr", width: 100, height: 10, transform: turned ? [0, 10, -10, 0, 50, y] : [10, 0, 0, 10, 50, y], fontName: "f", hasEOL: false });
  const page = {
    getViewport: () => viewport,
    getTextContent: async () => ({ items: [line("Dòng cũ", 700), line("Dòng dọc", 300, true)], styles: {} }),
  };
  const document = { numPages: 3, getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});
vi.mock("../shared/editor/pageText", () => ({
  PAGE_TEXT_FAMILY: "Text", loadPageTextFont: async () => {}, measurePageText: (text: string, size: number) => text.length * size * 0.5,
}));
vi.mock("./lineColors", () => ({ readLineColors: async () => ({ ink: "#102030", paper: "#fffff0" }) }));
const pictures = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./picture", () => ({ readPicture: pictures.read }));

const report: LinkReport = {
  isSigned: false,
  links: [
    { id: "0:0", pageIndex: 0, x: 10, y: 20, width: 100, height: 20, target: { kind: "url", url: "https://a.vn" } },
    { id: "1:0", pageIndex: 1, x: 10, y: 20, width: 100, height: 20, target: null },
  ],
};

async function open(data: LinkReport = { isSigned: false, links: [] }) {
  runner.start.mockReturnValue({ result: Promise.resolve(dataOutput("a.json", data)), cancel: () => {} });
  const user = userEvent.setup();
  const { container } = renderUi(<EditTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("radio", { name: "Chữ" });
  await act(async () => {});
  const layer = container.querySelector<HTMLElement>("[data-page-objects]")!;
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 800, right: 600, bottom: 800, x: 0, y: 0, toJSON: () => "" });
  layer.setPointerCapture = () => undefined;
  const drag = async (from: [number, number], to: [number, number]) => {
    fireEvent.pointerDown(layer, { button: 0, pointerId: 1, clientX: from[0], clientY: from[1] });
    fireEvent.pointerMove(layer, { pointerId: 1, clientX: to[0], clientY: to[1] });
    fireEvent.pointerUp(layer, { pointerId: 1, clientX: to[0], clientY: to[1] });
    await act(async () => {});
  };
  return { user, drag };
}
type User = Awaited<ReturnType<typeof open>>["user"];
const press = async (user: User, name: string) => {
  await user.click(screen.getByRole("button", { name }));
  await act(async () => {});
};
const tool = (user: User, name: string) => user.click(screen.getByRole("radio", { name }));
const lastInput = () => job.run.mock.lastCall![0];

describe("EditTool", () => {
  it("keeps the tool that was chosen while the file was still being read", async () => {
    let finish: (output: ReturnType<typeof dataOutput>) => void = () => {};
    runner.start.mockReturnValue({ result: new Promise((resolve) => (finish = resolve)), cancel: () => {} });
    const user = userEvent.setup();
    const { container } = renderUi(<EditTool />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
    await user.click(await screen.findByRole("radio", { name: "Chữ" }));
    await act(async () => finish(dataOutput("a.json", { isSigned: false, links: [] })));
    expect(screen.getByRole("radio", { name: "Chữ" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Thêm vào giữa trang" })).toBeInTheDocument();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = "";
  });

  it("writes text and saves it as broken on screen", async () => {
    const { user } = await open();
    await press(user, "Lưu PDF");
    expect(screen.getByRole("alert")).toHaveTextContent("Chưa có thay đổi");
    await tool(user, "Chữ");
    await press(user, "Thêm vào giữa trang");
    await press(user, "Lưu PDF");
    expect(screen.getByRole("alert")).toHaveTextContent("Trang 1 có ô chữ chưa có nội dung");
    fireEvent.change(screen.getByRole("textbox", { name: "Nội dung" }), { target: { value: "Xin\nchào" } });
    await user.click(screen.getByRole("radio", { name: "Giữa" }));
    await press(user, "Lưu PDF");
    expect(lastInput()).toMatchObject({
      file: { name: "a.pdf" }, outputName: "a_edited.pdf", images: [], links: { added: [], changed: [], removed: [] },
      marks: [{ kind: "text", pageIndex: 0, lines: ["Xin", "chào"], size: 14, align: "center", color: [0, 0, 0], width: 28 }],
    });
  });

  it("draws shapes, lines and covered areas", async () => {
    const { user, drag } = await open();
    await tool(user, "Hình");
    await drag([100, 100], [200, 150]);
    expect(screen.getByRole("button", { name: "Hình chữ nhật 1" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("checkbox", { name: "Tô bên trong" }));
    await user.click(screen.getByRole("checkbox", { name: "Có viền" }));
    const choose = async (name: string) => {
      await tool(user, "Hình");
      await user.click(screen.getByRole("button", { name: /Loại hình/ }));
      await user.click(await screen.findByRole("option", { name }));
    };
    await choose("Mũi tên");
    await drag([300, 300], [200, 400]);
    await choose("Che bằng màu");
    expect(screen.getByText(/Nội dung bị che vẫn còn trong tệp/)).toBeVisible();
    await drag([10, 500], [110, 520]);
    expect(screen.getByRole("link", { name: "Mở Che và xóa nội dung" })).toHaveAttribute("href", "#/redact");
    await press(user, "Lưu PDF");
    expect(lastInput().marks).toMatchObject([
      { kind: "rectangle", x: 100, y: 100, width: 100, height: 50, line: null, fill: [1, expect.any(Number), expect.any(Number)] },
      { kind: "line", hasArrow: true, from: { x: 300, y: 300 }, to: { x: 200, y: 400 } },
      { kind: "rectangle", x: 10, y: 500, width: expect.closeTo(100), height: 20, line: null, fill: [1, 1, 1] },
    ]);
  });

  it("replaces a line of the page in its size, colour and place, and says that the old one stays", async () => {
    const { user } = await open();
    await tool(user, "Thay chữ");
    expect(await screen.findByText(/Chữ cũ vẫn còn trong tệp/)).toBeVisible();
    const lines = within(await screen.findByRole("group", { name: "Các dòng chữ trên trang" })).getAllByRole("button");
    expect(lines).toHaveLength(1);
    lines[0].focus();
    await user.keyboard("{Enter}");
    await act(async () => {});
    const field = screen.getByRole("textbox", { name: "Nội dung" });
    expect(field).toHaveValue("Dòng cũ");
    expect(screen.getByText(/Chữ cũ vẫn còn trong tệp/)).toBeVisible();
    fireEvent.change(field, { target: { value: "Dòng mới" } });
    await press(user, "Lưu PDF");
    const [mark] = lastInput().marks;
    expect(mark).toMatchObject({ kind: "text", lines: ["Dòng mới"], size: 10, x: 50, color: [16 / 255, 32 / 255, 48 / 255], cover: { color: [1, 1, 240 / 255] } });
    expect(mark.y + 1.0425 * 10).toBeCloseTo(100);
    expect(mark.cover.x).toBeLessThan(50);
    // The same line again is the same text.
    await tool(user, "Thay chữ");
    await user.click(screen.getByRole("button", { name: "Thay dòng: Dòng cũ" }));
    expect(screen.getByRole("textbox", { name: "Nội dung" })).toHaveValue("Dòng mới");
  });

  it("adds a picture, and says what is wrong with another file", async () => {
    const { user } = await open();
    await tool(user, "Ảnh");
    const choose = async (name: string) => {
      const input = [...document.querySelectorAll<HTMLInputElement>('input[type="file"]')].find(({ accept }) => accept.includes("png"))!;
      fireEvent.change(input, { target: { files: [new File(["x"], name)] } });
      await act(async () => {});
    };
    pictures.read.mockResolvedValueOnce(null);
    await choose("a.webp");
    expect(screen.getByRole("alert")).toHaveTextContent("không phải ảnh JPG hoặc PNG");
    pictures.read.mockResolvedValueOnce({ file: new File(["x"], "a.png"), previewUrl: "blob:x", width: 800, height: 400 });
    await choose("a.png");
    await press(user, "Thêm vào mọi trang");
    await press(user, "Lưu PDF");
    expect(lastInput().images).toHaveLength(1);
    expect(lastInput().marks).toMatchObject([0, 1, 2].map((pageIndex) => ({ kind: "image", image: 0, pageIndex, width: 240, height: 120 })));
  });

  it("adds links and refuses a wrong address", async () => {
    window.location.hash = "#/edit?tool=link";
    const { user, drag } = await open();
    expect(screen.getByRole("radio", { name: "Liên kết" })).toBeChecked();
    await drag([100, 100], [200, 120]);
    await user.type(screen.getByRole("textbox", { name: "Địa chỉ web" }), "vidu");
    expect(screen.getByText(/Hãy nhập địa chỉ như/)).toBeVisible();
    await press(user, "Lưu PDF");
    expect(job.run).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox", { name: "Địa chỉ web" }), ".vn");
    await press(user, "Lưu PDF");
    expect(lastInput().links.added).toEqual([{ pageIndex: 0, x: 100, y: 100, width: 100, height: 20, target: { kind: "url", url: "https://vidu.vn" } }]);
  });

  it("shows the links of the file, changes and removes them, with undo", async () => {
    const { user } = await open(report);
    expect(screen.getByRole("button", { name: "Hoàn tác" })).toBeDisabled();
    const link = screen.getByRole("button", { name: "Liên kết đến https://a.vn" });
    fireEvent.focus(link);
    const field = screen.getByRole("textbox", { name: "Địa chỉ web" });
    fireEvent.change(field, { target: { value: "b.vn" } });
    await press(user, "Lưu PDF");
    expect(lastInput().links).toEqual({ added: [], removed: [], changed: [{ id: "0:0", target: { kind: "url", url: "https://b.vn" } }] });
    fireEvent.keyDown(screen.getByRole("button", { name: "Liên kết đến b.vn" }), { key: "Delete" });
    await press(user, "Lưu PDF");
    expect(lastInput().links).toEqual({ added: [], changed: [], removed: ["0:0"] });
    await press(user, "Hoàn tác");
    await press(user, "Hoàn tác");
    expect(screen.getByRole("button", { name: "Liên kết đến https://a.vn" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoàn tác" })).toBeDisabled();
  });

  it("warns about a signed file before saving", async () => {
    await open({ isSigned: true, links: [] });
    expect(screen.getAllByText(/Lưu thay đổi làm chữ ký mất hiệu lực/).length).toBeGreaterThan(0);
  });
});
