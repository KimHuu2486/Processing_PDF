import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { JobView } from "../../platform/useJob";
import { idleJob } from "../../test/job";
import { renderUi } from "../../test/renderUi";
import type { TextToPdfInput } from "./operation";
import TextToPdfTool from "./Tool";

const job = idleJob();
const used = vi.hoisted(() => ({ execution: vi.fn() }));
vi.mock("../shared/usePreparedOperations", () => ({ usePreparedOperations: () => {} }));
vi.mock("../../platform/useJob", () => ({
  useJob: (execution: { local: { id: string } }) => {
    used.execution(execution.local.id);
    return job as JobView;
  },
}));

const lastInput = () => vi.mocked(job.run).mock.lastCall![0] as TextToPdfInput;

describe("TextToPdfTool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.location.hash = "";
  });

  it("recognises Markdown by its name and lets the user choose otherwise", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<TextToPdfTool />);
    await user.upload(container.querySelector<HTMLInputElement>("input[type=file]")!, new File(["# A"], "ghi-chu.md"));
    expect(await screen.findByRole("radio", { name: "Markdown" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(used.execution).toHaveBeenLastCalledWith("markdown-to-pdf");
    expect(lastInput()).toMatchObject({ pageSize: "a4", fontSize: 11, outputName: "ghi-chu.pdf" });

    await user.click(screen.getByRole("radio", { name: "Chữ thường" }));
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(used.execution).toHaveBeenLastCalledWith("txt-to-pdf");
  });

  it("makes a PDF of typed text, and asks for text first", async () => {
    const user = userEvent.setup();
    renderUi(<TextToPdfTool />);
    await user.click(screen.getByRole("radio", { name: "Dán hoặc gõ" }));
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Hãy dán hoặc gõ nội dung trước.");
    expect(job.run).not.toHaveBeenCalled();

    await user.type(screen.getByRole("textbox", { name: "Nội dung" }), "Xin chào");
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(lastInput().outputName).toBe("Văn bản.pdf");
    expect(new TextDecoder().decode(await lastInput().file.blob.arrayBuffer())).toBe("Xin chào");
  });

  it("does not run with a font size outside the limits", async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<TextToPdfTool />);
    await user.upload(container.querySelector<HTMLInputElement>("input[type=file]")!, new File(["a"], "a.txt"));
    await user.click(await screen.findByRole("button", { name: "Thêm tùy chọn" }));
    const size = screen.getByRole("spinbutton", { name: "Cỡ chữ" });
    await user.clear(size);
    await user.type(size, "99");
    await user.click(screen.getByRole("button", { name: "Tạo PDF" }));
    expect(job.run).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent).join()).toContain("Kiểm tra lại cỡ chữ");
  });
});
