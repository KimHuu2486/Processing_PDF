import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dataOutput } from "../../pdf/jobData";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { FormReport, ReportedField } from "./operation";
import FillFormTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
const runner = vi.hoisted(() => ({ start: vi.fn(), saved: vi.fn() }));
vi.mock("../../platform/instance", () => ({
  privacyPolicy: { localOnly: false },
  jobRunner: { prepare: () => () => {}, start: runner.start },
}));
vi.mock("../shared/saveFile", () => ({ saveFile: runner.saved }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 2 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { numPages: 2, getPage: async () => page };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});
const media = vi.hoisted(() => ({ isNarrow: false }));
vi.mock("../../ui/lib/useMediaQuery", async (original) => ({ ...(await original<object>()), useHasNoSidePanel: () => media.isNarrow }));

const at = (y: number, pageIndex = 0) => ({ pageIndex, x: 20, y, width: 200, height: 20 });
const field = (name: string, kind: ReportedField["kind"], patch: Partial<ReportedField> = {}): ReportedField => ({
  name, kind, value: "", options: [], canFill: true, isRequired: false, isMultiline: false, allowsSeveral: false, allowsOther: false,
  isCalculated: false, pages: [0], places: [at(20)], ...patch,
});
const FIELDS: ReportedField[] = [
  field("ten", "text", { label: "Họ tên", value: "Cũ", isRequired: true, maxLength: 10 }),
  field("dongy", "checkbox", { value: false, places: [at(60)] }),
  field("gioi", "radio", { value: null, options: [{ value: "0", label: "Nam" }, { value: "1", label: "Nữ" }], places: [{ ...at(100), option: "0" }, { ...at(130), option: "1" }] }),
  field("tinh", "dropdown", { options: [{ value: "Huế", label: "Huế" }], places: [at(160)] }),
  field("sau", "text", { places: [at(20, 1)], pages: [1] }),
  field("khoa", "text", { canFill: false, value: "x" }),
];
const reportOf = (values: Record<string, unknown> = {}, extra: Partial<FormReport> = {}): FormReport => ({
  status: "form", hasXfa: false, isSigned: false,
  fields: FIELDS.map((item) => (item.name in values ? { ...item, value: values[item.name] as ReportedField["value"] } : item)), ...extra,
});
const pdf = (warnings: unknown[] = []) => ({ files: [{ name: "x.pdf", mimeType: "application/pdf", blob: new Blob(["next"]) }], warnings });

/** Answers each operation by its id, in turn. */
let answers: Record<string, unknown[]>;
const started = (id: string) => runner.start.mock.calls.filter(([{ local }]) => local.id === id).map(([, input]) => input);

async function open(hash = "") {
  window.location.hash = hash;
  const user = userEvent.setup();
  const { container } = renderUi(<FillFormTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("button", { name: "Lưu biểu mẫu" }).catch(() => {});
  await act(async () => {});
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
const submit = (user: User) => user.click(screen.getByRole("button", { name: "Lưu biểu mẫu" }));
const menu = async (user: User, item: string) => {
  await user.click(screen.getByRole("button", { name: "Thao tác khác" }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
};

describe("FillFormTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    media.isNarrow = false;
    window.location.hash = "";
    answers = { "read-form": [dataOutput("a.json", reportOf())] };
    runner.start.mockImplementation(({ local }: { local: { id: string } }) => {
      const queue = answers[local.id] ?? [];
      const answer = queue.length > 1 ? queue.shift() : queue[0];
      return { cancel: () => {}, result: answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer) };
    });
  });

  it("fills in fields on the page and saves only what changed", async () => {
    const user = await open();
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Điền hoặc thay đổi ít nhất một ô.");
    const name = screen.getByRole("textbox", { name: "Họ tên (bắt buộc)" });
    expect(name).toHaveValue("Cũ");
    await user.clear(name);
    await user.type(name, "Trần Thị Ánh Tuyết");
    expect(name).toHaveValue("Trần Thị Á");
    await user.click(screen.getByRole("checkbox", { name: "dongy" }));
    await user.click(screen.getByRole("radio", { name: "gioi: Nữ" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "tinh" }), "Huế");
    expect(screen.queryByRole("textbox", { name: "khoa" })).toBeNull();
    await submit(user);
    expect(job.run).toHaveBeenCalledWith({
      file: expect.objectContaining({ name: "a.pdf" }), outputName: "a_filled.pdf",
      values: { ten: "Trần Thị Á", dongy: true, gioi: "1", tinh: "Huế" },
    });
  });

  it("goes on to the next page with the Tab key, and takes typing back in one step", async () => {
    const user = await open();
    const name = screen.getByRole("textbox", { name: "Họ tên (bắt buộc)" });
    await user.type(name, "abc");
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(name).toHaveValue("Cũ");
    act(() => screen.getByRole("combobox", { name: "tinh" }).focus());
    await user.tab();
    expect(screen.getByRole("textbox", { name: "sau" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("combobox", { name: "tinh" })).toHaveFocus();
  });

  it("says how many required fields are empty", async () => {
    const user = await open();
    await user.clear(screen.getByRole("textbox", { name: "Họ tên (bắt buộc)" }));
    expect(screen.getByText("Còn 1 ô bắt buộc chưa điền.")).toBeInTheDocument();
  });

  it("uses large controls below the page on phones", async () => {
    media.isNarrow = true;
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Điền ô Họ tên (bắt buộc)" }));
    const content = screen.getByRole("textbox", { name: "Nội dung" });
    expect(content).toHaveFocus();
    await user.clear(content);
    await user.type(content, "Ánh");
    await user.click(screen.getByRole("button", { name: "Ô sau" }));
    await user.click(screen.getByRole("checkbox", { name: "Đánh dấu ô này" }));
    // A tap on one of several boxes chooses it.
    await user.click(screen.getByRole("button", { name: "Điền ô gioi: Nam" }));
    await submit(user);
    expect(job.run).toHaveBeenCalledWith(expect.objectContaining({ values: { ten: "Ánh", dongy: true, gioi: "0" } }));
  });

  it("brings the original values back, which can be undone", async () => {
    answers["read-form"].push(dataOutput("b.json", reportOf({ ten: "Mặc định" })));
    answers["reset-form"] = [pdf()];
    const user = await open();
    await user.click(screen.getByRole("checkbox", { name: "dongy" }));
    await menu(user, "Đặt lại biểu mẫu");
    expect(await screen.findByText("Đã đưa 2 ô về giá trị ban đầu.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Họ tên (bắt buộc)" })).toHaveValue("Mặc định");
    expect(screen.getByRole("checkbox", { name: "dongy" })).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(screen.getByRole("checkbox", { name: "dongy" })).toBeChecked();
  });

  it("imports data into the fields for review", async () => {
    answers["read-form"].push(dataOutput("b.json", reportOf({ ten: "Từ tệp" })));
    answers["import-form"] = [pdf([
      { key: "fill-form.warning.unknown-fields", params: { fields: "la" } }, { key: "fill-form.warning.signature" },
    ])];
    await open("#/fill-form?action=import");
    const dialog = screen.getByRole("dialog");
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["{}"], "du-lieu.json")] } });
    expect(await screen.findByText(/Đã nhập dữ liệu, 1 ô thay đổi\. Biểu mẫu không có các ô này nên đã bỏ qua: la\.$/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Họ tên (bắt buộc)" })).toHaveValue("Từ tệp");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("exports what is on the screen", async () => {
    answers["fill-form"] = [pdf()];
    answers["export-form"] = [{ files: [{ name: "a_form.json", mimeType: "application/json", blob: new Blob(["{}"]) }], warnings: [] }];
    const user = await open();
    await user.click(screen.getByRole("checkbox", { name: "dongy" }));
    await menu(user, "Xuất dữ liệu");
    await user.click(screen.getByRole("radio", { name: "JSON" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tải dữ liệu xuống" }));
    await vi.waitFor(() => expect(runner.saved).toHaveBeenCalledWith("a_form.json", expect.any(Blob)));
    expect(started("fill-form")[0].values).toEqual({ dongy: true });
    expect(started("export-form")[0]).toMatchObject({ format: "json", file: { name: "a.pdf" } });
  });

  it("says that a file has no form", async () => {
    answers["read-form"] = [dataOutput("a.json", reportOf({}, { status: "none", fields: [] }))];
    await open();
    expect(await screen.findByText("Tệp này không có ô điền nào.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lưu biểu mẫu" })).toBeNull();
  });
});
