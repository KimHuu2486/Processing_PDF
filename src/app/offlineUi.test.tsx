import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OfflineState } from "../offline/offline";
import { offline } from "../offline/instance";
import { App } from "./App";
import { ErrorBoundary } from "./ErrorBoundary";
import { AppUi } from "./AppUi";
import { sendFilesTo, takeFiles } from "./openFiles";

vi.mock("../platform/registry", () => ({
  missingTools: [],
  tools: [
    {
      id: "demo",
      execution: "local",
      category: "edit",
      capabilities: [1],
      title: { vi: "Thử", en: "Demo" },
      description: { vi: "", en: "" },
      aliases: { vi: [], en: [] },
      accept: [".pdf"],
      icon: () => null,
      Component: () => <DemoTool />,
    },
  ],
}));

// Simple tools stand in the same frame as the home page.
async function demoPage() {
  const { AppPage } = await import("./AppPage");
  return AppPage;
}
let Frame: Awaited<ReturnType<typeof demoPage>>;
function DemoTool() {
  return (
    <Frame>
      <h1>Thử</h1>
    </Frame>
  );
}

const show = (state: OfflineState) => vi.spyOn(offline, "get").mockReturnValue(state);
const start = (hash: string) => {
  window.location.hash = hash;
  return render(<App />);
};

describe("offline use", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Frame = await demoPage();
  });

  it("offers a new version on the home page and applies it when the user agrees", async () => {
    show({ storage: "complete", hasUpdate: true });
    const apply = vi.spyOn(offline, "applyUpdate").mockImplementation(() => {});
    start("");
    expect(screen.getByText("Có phiên bản mới.")).toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Dùng phiên bản mới" }));
    expect(apply).toHaveBeenCalledOnce();
  });

  it("does not offer it beside a tool, where a file may be open", () => {
    show({ storage: "complete", hasUpdate: true });
    start("#/demo");
    expect(screen.getByRole("heading", { name: "Thử" })).toBeInTheDocument();
    expect(screen.queryByText("Có phiên bản mới.")).not.toBeInTheDocument();
  });

  it.each([
    ["none", "Trình duyệt này chưa lưu ứng dụng, nên cần có mạng để mở trang."],
    ["storing", "Đang lưu ứng dụng vào trình duyệt để dùng khi không có mạng."],
    ["partly", /Phần giúp hiển thị một số bản quét và phông chữ chưa lưu xong\.$/],
    ["complete", "Các công cụ xử lý trên máy đã dùng được khi không có mạng."],
  ] as const)("says what is stored: %s", (storage, text) => {
    show({ storage, hasUpdate: false });
    start("#/privacy");
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("has a menu entry for the installation only while the browser offers it", async () => {
    start("");
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.queryByRole("menuitem", { name: "Cài ứng dụng" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    const prompt = vi.fn(async () => undefined);
    act(() => void window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt })));
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Cài ứng dụng" }));
    expect(prompt).toHaveBeenCalledOnce();
  });
});

describe("ErrorBoundary", () => {
  it.each([
    ["Failed to fetch dynamically imported module: x.js", "Không tải được phần này của trang"],
    ["error loading dynamically imported module: x.js", "Không tải được phần này của trang"],
    ["Importing a module script failed.", "Không tải được phần này của trang"],
    ["Unable to preload CSS for /assets/x.css", "Không tải được phần này của trang"],
  ])("tells missing code from a crash: %s", (message, title) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = () => {
      throw new Error(message);
    };
    render(<AppUi><ErrorBoundary><Broken /></ErrorBoundary></AppUi>);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  });

  describe("lost code", () => {
    const Broken = () => {
      throw new Error("Failed to fetch dynamically imported module: x.js");
    };
    const crash = (type: string, answer = vi.fn(async () => new Response(""))) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubGlobal("fetch", answer);
      vi.stubGlobal("performance", { ...performance, now: () => 0, getEntriesByType: () => [{ type }] });
      const reload = vi.spyOn(offline, "applyUpdate").mockImplementation(() => {});
      render(<AppUi><ErrorBoundary><Broken /></ErrorBoundary></AppUi>);
      return reload;
    };
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      takeFiles("demo");
      document.head.innerHTML = "";
    });

    beforeEach(() => {
      document.head.innerHTML = '<link rel="modulepreload" href="/assets/Tool.js">';
    });

    it("gets the files past the caches and loads the page again by itself", async () => {
      const answer = vi.fn(async () => new Response(""));
      const reload = crash("navigate", answer);
      expect(screen.queryByRole("alert")).toBeNull();
      await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
      expect(answer).toHaveBeenCalledWith(expect.stringMatching(/Tool\.js$/), expect.objectContaining({ cache: "reload" }));
    });

    it("explains the problem instead if the network does not answer", async () => {
      const reload = crash("navigate", vi.fn(() => Promise.reject(new TypeError("offline"))));
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(reload).not.toHaveBeenCalled();
    });

    it("does so only once in a row", () => {
      expect(crash("reload")).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it("leaves the choice to the user while a file is on its way to the tool", () => {
      sendFilesTo("demo", [new File(["x"], "a.pdf")]);
      expect(crash("navigate")).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });
});
