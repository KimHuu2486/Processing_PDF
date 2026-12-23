import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setLocale } from "../platform/i18n";
import { idleJob } from "../test/job";
import { App } from "./App";

// jsdom has no Worker, which a tool prepares when it opens.
const job = idleJob();
vi.mock("../platform/useJob", () => ({ useJob: () => job }));

async function goTo(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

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

  it("lists every tool on the home page", () => {
    render(<App />);
    expect(screen.getByText("7 công cụ")).toBeInTheDocument();
    const cards = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(cards).toEqual([
      "Gộp PDF", "Tách PDF", "Sắp xếp PDF", "Ảnh sang PDF", "Quét sang PDF", "Đánh số trang", "Cắt lề PDF",
    ]);
  });

  it("switches the language, the document language and the title", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "EN – Switch to English" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("heading", { level: 3, name: "Merge PDF" })).toBeInTheDocument();
    expect(localStorage.getItem("pdf-tools.locale")).toBe("en");
    await goTo("#/merge");
    await waitFor(() => expect(document.title).toBe("Merge PDF — PDF Tools"));
    expect(await screen.findByRole("heading", { level: 1, name: "Merge PDF" })).toBeInTheDocument();
  });

  it("stays on the tool when a fragment is not a route", async () => {
    render(<App />);
    await goTo("#/split");
    expect(await screen.findByRole("heading", { level: 1, name: "Tách PDF" })).toBeInTheDocument();
    await goTo("#main-content");
    expect(screen.getByRole("heading", { level: 1, name: "Tách PDF" })).toBeInTheDocument();
    await goTo("#/does-not-exist");
    expect(screen.getByRole("heading", { level: 1, name: "Không tìm thấy công cụ" })).toBeInTheDocument();
  });
});
