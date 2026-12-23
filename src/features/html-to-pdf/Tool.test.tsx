import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { textInputs } from "../../../e2e/fixtures";
import { renderUi } from "../../test/renderUi";
import HtmlToPdfTool from "./Tool";

const htmlFile = (content: string) => new File([content], "trang.html", { type: "text/html" });

async function open(content: string) {
  const user = userEvent.setup();
  const { container } = renderUi(<HtmlToPdfTool />);
  await user.upload(container.querySelector("input")!, htmlFile(content));
  return user;
}

describe("HtmlToPdfTool", () => {
  it("prints a frame that cannot run scripts, and says who saves the file", async () => {
    const user = await open(textInputs().html.toString());
    const frame = await screen.findByTitle<HTMLIFrameElement>("Xem trước trang HTML");
    expect(frame.getAttribute("sandbox")).toBe("allow-same-origin allow-modals");
    expect(frame.getAttribute("srcdoc")).not.toContain("example.invalid");
    expect(screen.getByText(/nằm ngoài tệp không được đưa vào/)).toBeInTheDocument();
    expect(screen.getByText(/Mã trong trang không chạy/)).toBeInTheDocument();

    const print = vi.fn();
    Object.assign(frame.contentWindow!, { print, focus: vi.fn() });
    await user.click(screen.getByRole("button", { name: "Mở hộp thoại in" }));
    expect(print).toHaveBeenCalledOnce();
    expect(screen.getByText(/Trình duyệt lưu tệp PDF vào thư mục/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mở lại hộp thoại in" }));
    expect(print).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: "Làm tệp khác" }));
    expect(screen.queryByTitle("Xem trước trang HTML")).not.toBeInTheDocument();
  });

  it("does not open a page that has nothing to print", async () => {
    await open('<div id="app"></div><script src="app.js"></script>');
    expect(await screen.findByRole("alert")).toHaveTextContent("không có nội dung để in");
    expect(screen.queryByRole("button", { name: "Mở hộp thoại in" })).not.toBeInTheDocument();
  });

  it("says when the browser cannot print", async () => {
    const user = await open("<p>x</p>");
    const frame = await screen.findByTitle<HTMLIFrameElement>("Xem trước trang HTML");
    Object.assign(frame.contentWindow!, { print: undefined });
    await user.click(screen.getByRole("button", { name: "Mở hộp thoại in" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Trình duyệt này không in được");
  });
});
