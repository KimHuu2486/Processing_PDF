import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setLocale } from "../platform/i18n";
import { tools } from "../platform/registry";
import { idleJob } from "../test/job";
import { App } from "./App";

// jsdom has no Worker, which a tool prepares when it opens.
const job = idleJob();
vi.mock("../platform/useJob", () => ({ useJob: () => job }));
vi.mock("../platform/instance", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  jobRunner: { prepare: () => () => {} },
}));

async function goTo(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}
const names = (heading: string) =>
  within(screen.getByRole("region", { name: heading }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("App", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    window.location.hash = "";
  });
  afterEach(() => {
    act(() => setLocale("vi"));
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("lists every tool on the home page, by category", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Công cụ PDF" })).toBeInTheDocument();
    const inCategory = (category: string) =>
      tools.filter((tool) => tool.category === category).map(({ id }) => `#/${id}`);
    expect(names("Sắp xếp trang")).toEqual(inCategory("organize"));
    expect(names("Sắp xếp trang")).toContain("#/merge");
    expect(names("Chuyển sang PDF")).toEqual(inCategory("to-pdf"));
    expect(names("Chuyển sang PDF")).toContain("#/images-to-pdf");
    expect(names("Chỉnh sửa")).toEqual(inCategory("edit"));
    expect(names("Chỉnh sửa")).toContain("#/crop");
    expect(names("Bảo mật")).toEqual(inCategory("security"));
    expect(names("Ký và biểu mẫu")).toEqual(inCategory("forms"));
    expect(screen.getByText("By KimHuu")).toBeInTheDocument();
  });

  it("finds a tool without diacritics and by an alias of the other language", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole("combobox", { name: "Tìm công cụ" }), "ghep");
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("Gộp PDF");
    await user.clear(screen.getByRole("combobox"));
    await user.type(screen.getByRole("combobox"), "combine");
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("Gộp PDF");
  });

  it("switches the language from the menu, with the document language and the title", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Menu" }));
    await user.click(screen.getByRole("menuitemradio", { name: "English" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("link", { name: /^Merge PDF/ })).toBeInTheDocument();
    expect(localStorage.getItem("pdf-tools.locale")).toBe("en");
    await goTo("#/merge");
    await waitFor(() => expect(document.title).toBe("Merge PDF — PDF Tools"));
    expect(await screen.findByRole("heading", { level: 1, name: "Merge PDF" })).toBeInTheDocument();
  });

  it("switches the theme from the menu", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Menu" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Tối" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("pdf-tools.theme")).toBe("dark");
  });

  it("stays on the tool when a fragment is not a route", async () => {
    render(<App />);
    await goTo("#/split");
    expect(await screen.findByRole("heading", { level: 1, name: "Tách PDF" })).toBeInTheDocument();
    await goTo("#main");
    expect(screen.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeInTheDocument();
    await goTo("#/does-not-exist");
    expect(screen.getByRole("heading", { level: 1, name: "Không tìm thấy trang này" })).toBeInTheDocument();
  });

  it("moves focus to the content of a new route once it has loaded", async () => {
    render(<App />);
    await goTo("#/split");
    await screen.findByRole("heading", { level: 1, name: "Tách PDF" });
    await waitFor(() => expect(screen.getByRole("main")).toHaveFocus());
  });

  it("puts used and pinned tools first and stores nothing but their ids", async () => {
    localStorage.setItem("pdf-tools.pinned", JSON.stringify(["crop", "gone"]));
    render(<App />);
    expect(names("Đã ghim")).toEqual(["#/crop"]);
    await goTo("#/merge");
    await screen.findByRole("heading", { level: 1, name: "Gộp PDF" });
    await goTo("#/");
    expect(names("Dùng gần đây")).toEqual(["#/merge"]);
    expect(JSON.parse(localStorage.getItem("pdf-tools.recent")!)).toEqual(["merge"]);
  });

  it("offers only the tools that take an opened file, and opens the chosen one", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["pdf"], "hop-dong.pdf", { type: "application/pdf" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Chọn việc cần làm với tệp này" });
    expect(dialog).toHaveTextContent("hop-dong.pdf");
    expect(within(dialog).queryByRole("button", { name: /Ảnh sang PDF/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /Tách PDF/ }));
    expect(window.location.hash).toBe("#/split");
    expect(JSON.stringify({ ...localStorage })).not.toContain("hop-dong");
  });

  it("says so when no tool takes the file", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(["x"], "ghi-chu.docx"),
    );
    expect(await screen.findByRole("dialog")).toHaveTextContent("Không có công cụ nào mở được tệp này");
  });
});
