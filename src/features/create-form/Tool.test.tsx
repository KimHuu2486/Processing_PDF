import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import CreateFormTool from "./Tool";

const job = idleJob();
vi.mock("../../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../shared/pdfInput", () => ({ selectPdf: async (file: File) => ({ file, pageCount: 2 }) }));
vi.mock("../shared/pdfPreview", () => ({ PdfPageCanvas: () => <canvas />, LazyPdfPageCanvas: () => <canvas /> }));
vi.mock("../shared/usePdfDocument", () => {
  const page = { getViewport: () => ({ width: 600, height: 800 }) };
  const document = { numPages: 2, getPage: async () => page, getFieldObjects: async () => ({ "Ô chữ 1": [{}] }) };
  return { usePdfDocument: () => ({ document, loading: false, error: null }) };
});

async function open() {
  const user = userEvent.setup();
  const { container } = renderUi(<CreateFormTool />);
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, new File(["pdf"], "a.pdf", { type: "application/pdf" }));
  await screen.findByRole("radio", { name: "Ô chữ" });
  await act(async () => {});
  return user;
}
type User = Awaited<ReturnType<typeof open>>;
const add = (user: User, kind: string) => user.click(screen.getByRole("radio", { name: kind }));
const submit = (user: User) => user.click(screen.getByRole("button", { name: "Tạo biểu mẫu" }));
const lastInput = () => job.run.mock.lastCall![0];

describe("CreateFormTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks for a field first", async () => {
    const user = await open();
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent("Chọn một loại ô để thêm vào trang.");
    expect(job.run).not.toHaveBeenCalled();
  });

  it("adds a text box with a name the file does not use, and changes it", async () => {
    const user = await open();
    await add(user, "Ô chữ");
    const name = screen.getByRole("textbox", { name: "Tên ô" });
    expect(name).toHaveValue("Ô chữ 2");
    await user.clear(name);
    await user.type(name, "Ô chữ 1");
    await submit(user);
    expect(screen.getAllByText("Tên ô Ô chữ 1 đã được dùng. Hãy đặt tên khác.")).not.toHaveLength(0);
    expect(job.run).not.toHaveBeenCalled();
    await user.clear(name);
    await user.type(name, "Họ tên");
    await user.click(screen.getByRole("checkbox", { name: "Bắt buộc điền" }));
    await submit(user);
    expect(lastInput()).toMatchObject({ outputName: "a_form.pdf", fields: [{ type: "text", name: "Họ tên", isRequired: true, place: { pageIndex: 0 } }] });
  });

  it("keeps the choices of one question together", async () => {
    const user = await open();
    await add(user, "Chọn một");
    await user.click(screen.getByRole("button", { name: "Thêm lựa chọn" }));
    const choice = screen.getByRole("textbox", { name: "Tên lựa chọn" });
    expect(choice).toHaveValue("Lựa chọn 3");
    const name = screen.getByRole("textbox", { name: "Tên ô" });
    await user.clear(name);
    await user.type(name, "Giới tính");
    expect(screen.getByRole("button", { name: "Giới tính: Lựa chọn 1" })).toBeInTheDocument();
    await submit(user);
    expect(lastInput().fields).toMatchObject([
      { type: "radio", name: "Giới tính", choices: [{ label: "Lựa chọn 1" }, { label: "Lựa chọn 2" }, { label: "Lựa chọn 3" }] },
    ]);
  });

  it("takes one choice per line", async () => {
    const user = await open();
    await add(user, "Thả xuống");
    const options = screen.getByRole("textbox", { name: "Các lựa chọn" });
    await user.clear(options);
    await submit(user);
    expect(screen.getByRole("alert")).toHaveTextContent(/cần các lựa chọn khác nhau/);
    await user.type(options, "Huế{Enter}Hà Nội");
    await submit(user);
    expect(lastInput().fields).toMatchObject([{ type: "dropdown", options: ["Huế", "Hà Nội"] }]);
  });

  it("says that a signature field does not sign", async () => {
    const user = await open();
    await add(user, "Chữ ký");
    expect(screen.getByText("Đây là chỗ trống để ký số bằng ứng dụng khác.")).toBeInTheDocument();
  });
});
