import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dataOutput } from "../../pdf/jobData";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { AnnotationReport, ReportedAnnotation } from "./operation";
import AnnotateTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
const runner = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false }, jobRunner: { prepare: () => () => {}, start: runner.start },
}));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 2 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
const pageText = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock("../shared/usePdfDocument", () => {
  const viewport = { width: 600, height: 800, transform: [1, 0, 0, -1, 0, 800] };
  const page = { getViewport: () => viewport, getTextContent: async () => ({ items: pageText.items, styles: {} }) };
  const document = { numPages: 2, getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});
vi.mock("../shared/editor/pageLines", async (original) => {
  const actual = await original<typeof import("../shared/editor/pageLines")>();
  // jsdom cannot measure letters.
  return { ...actual, readPageLines: (page: Parameters<typeof actual.readPageLines>[0]) => actual.readPageLines(page, (text) => text.length) };
});

const line = (str: string, y: number) => ({ str, dir: "ltr", width: 100, height: 10, transform: [10, 0, 0, 10, 50, y], fontName: "f", hasEOL: false });
const reported = (extra: Partial<ReportedAnnotation>): ReportedAnnotation => ({
  id: "0:0", canvasId: "5R", pageIndex: 0, x: 10, y: 20, width: 100, height: 20, type: "Square", shape: null,
  contents: "Hình cũ", author: "Bình", replies: [], hasLook: true, canComment: true, isLocked: false, ...extra,
});

async function open(report: AnnotationReport = { isSigned: false, annotations: [] }) {
  runner.start.mockReturnValue({ result: Promise.resolve(dataOutput("a.json", report)), cancel: () => {} });
  const user = userEvent.setup();
  const { container } = renderUi(<AnnotateTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("radio", { name: "Tô sáng" });
  await act(async () => {});
  const layer = container.querySelector<HTMLElement>("[data-page-objects]")!;
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 800, right: 600, bottom: 800, x: 0, y: 0, toJSON: () => "" });
  layer.setPointerCapture = () => undefined;
  const drag = async (...points: [number, number][]) => {
    const [first, ...rest] = points;
    fireEvent.pointerDown(layer, { button: 0, pointerId: 1, clientX: first[0], clientY: first[1] });
    for (const [clientX, clientY] of rest) fireEvent.pointerMove(layer, { pointerId: 1, clientX, clientY });
    const [clientX, clientY] = points[points.length - 1];
    fireEvent.pointerUp(layer, { pointerId: 1, clientX, clientY });
    await act(async () => {});
  };
  const tool = async (name: string) => {
    await user.click(screen.getByRole("radio", { name }));
    await act(async () => {});
  };
  const press = async (name: string) => {
    await user.click(screen.getByRole("button", { name }));
    await act(async () => {});
  };
  return { user, drag, tool, press };
}
const lastInput = () => job.run.mock.lastCall![0];

beforeEach(() => {
  job.run.mockClear();
  // At y 90 to 100 and 110 to 120 from the top.
  pageText.items = [line("Dòng thứ nhất", 702), line("Dòng thứ hai", 682)];
});

describe("AnnotateTool", () => {
  it("keeps the tool that was chosen while the file was still being read", async () => {
    let finish: (output: ReturnType<typeof dataOutput>) => void = () => {};
    runner.start.mockReturnValue({ result: new Promise((resolve) => (finish = resolve)), cancel: () => {} });
    const user = userEvent.setup();
    const { container } = renderUi(<AnnotateTool />);
    await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
    await user.click(await screen.findByRole("radio", { name: "Ghi chú" }));
    expect(screen.queryByRole("button", { name: "Thêm vào giữa trang" })).toBeNull();
    await act(async () => finish(dataOutput("a.json", { isSigned: false, annotations: [] })));
    expect(screen.getByRole("button", { name: "Thêm vào giữa trang" })).toBeInTheDocument();
  });

  it("marks text by dragging, and undoes it", async () => {
    const { drag, tool, press } = await open();
    await tool("Tô sáng");
    await drag([50, 95], [90, 95], [150, 115]);
    expect(screen.getByRole("button", { name: "Tô sáng 1" })).toBeInTheDocument();
    await press("Lưu PDF");
    expect(lastInput().added).toHaveLength(1);
    expect(lastInput().added[0]).toMatchObject({ pageIndex: 0, shape: { kind: "highlight" } });
    expect(lastInput().added[0].shape.quads).toHaveLength(2);
    await press("Hoàn tác");
    expect(screen.queryByRole("button", { name: "Tô sáng 1" })).toBeNull();
  });

  it("offers areas on a page without text", async () => {
    pageText.items = [];
    const { drag, tool, press } = await open();
    await tool("Gạch chân");
    expect(screen.getByText(/Trang này không có chữ chọn được/)).toBeInTheDocument();
    await drag([100, 100], [300, 130]);
    await press("Thêm vùng vào giữa trang");
    await press("Lưu PDF");
    expect(lastInput().added).toHaveLength(2);
    expect(lastInput().added[0].shape.quads[0][0]).toEqual({ x: 100, y: 100 });
  });

  it("joins strokes that lie close together", async () => {
    const { drag, tool, press } = await open();
    await tool("Vẽ");
    await drag([100, 300], [150, 320]);
    await drag([120, 290], [130, 340]);
    await drag([400, 600], [450, 620]);
    await press("Lưu PDF");
    expect(lastInput().added.map(({ shape }: { shape: { strokes: unknown[] } }) => shape.strokes.length)).toEqual([2, 1]);
  });

  it("asks for the text of a note", async () => {
    const { user, tool, press } = await open();
    await tool("Ghi chú");
    await press("Thêm vào giữa trang");
    await press("Lưu PDF");
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getByText(/Trang 1 có ghi chú chưa có nội dung/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ghi chú 1" }));
    await user.type(screen.getByRole("textbox", { name: "Nội dung ghi chú" }), "Xem lại");
    await press("Lưu PDF");
    expect(lastInput().added).toMatchObject([{ contents: "Xem lại", shape: { kind: "note" } }]);
  });

  it("marks every place of a text without dragging", async () => {
    const { user, tool, press } = await open();
    await tool("Gạch ngang");
    await press("Tìm chữ để đánh dấu");
    const dialog = within(screen.getByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Đánh dấu mọi chỗ" }));
    expect(dialog.getByText("Hãy nhập chữ cần tìm.")).toBeInTheDocument();
    await user.type(dialog.getByRole("textbox", { name: "Chữ cần tìm" }), "không có");
    await user.click(dialog.getByRole("button", { name: "Đánh dấu mọi chỗ" }));
    expect(await dialog.findByText(/Không tìm thấy chữ này/)).toBeInTheDocument();
    await user.clear(dialog.getByRole("textbox", { name: "Chữ cần tìm" }));
    await user.type(dialog.getByRole("textbox", { name: "Chữ cần tìm" }), "DÒNG{Enter}");
    // Twice on each of the two pages.
    expect(await screen.findByText("Đã đánh dấu 4 chỗ.")).toBeInTheDocument();
    await press("Lưu PDF");
    expect(lastInput().added.map(({ pageIndex, shape }: { pageIndex: number; shape: { kind: string } }) => [pageIndex, shape.kind]))
      .toEqual([[0, "strikeout"], [0, "strikeout"], [1, "strikeout"], [1, "strikeout"]]);
  });

  it("lists, changes and removes annotations of the file", async () => {
    const { user, press } = await open({
      isSigned: true,
      annotations: [reported({ replies: [{ author: "Chi", contents: "Đồng ý" }] }), reported({ id: "1:0", pageIndex: 1, contents: "Trang sau" })],
    });
    expect(screen.getAllByText(/Lưu thay đổi làm chữ ký mất hiệu lực/).length).toBeGreaterThan(0);
    await press("Lưu PDF");
    expect(job.run).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("region", { name: "Trang 2" })).getByRole("button", { name: "Hình vẽ 2: Trang sau" }));
    await press("Xóa");
    await user.click(within(screen.getByRole("region", { name: "Mọi ghi chú" })).getByRole("button", { name: "Hình vẽ 1: Hình cũ" }));
    expect(screen.getByText("Người ghi: Bình")).toBeInTheDocument();
    expect(screen.getByText("Đồng ý")).toBeInTheDocument();
    expect(screen.getByText(/cũng xóa 1 trả lời/)).toBeInTheDocument();
    const field = screen.getByRole("textbox", { name: "Lời ghi chú (không bắt buộc)" });
    await user.clear(field);
    await user.type(field, "Đã sửa");
    await press("Lưu PDF");
    expect(lastInput()).toMatchObject({ added: [], changed: [{ id: "0:0", contents: "Đã sửa" }], removed: ["1:0"] });
  });

  it("leaves locked annotations alone", async () => {
    const { user } = await open({ isSigned: false, annotations: [reported({ isLocked: true, canComment: false })] });
    const object = within(document.querySelector<HTMLElement>("[data-page-objects]")!).getByRole("button", { name: "Hình vẽ 1: Hình cũ" });
    await user.click(object);
    expect(screen.getByText(/bị khóa trong tệp/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xóa" })).toBeNull();
    fireEvent.keyDown(object, { key: "Delete" });
    expect(object).toBeInTheDocument();
  });
});
