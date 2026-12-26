import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FileText, Files } from "lucide-react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { JobError } from "../platform/errors";

// A made-up tool that needs an upload, next to one that does not.
vi.mock("../platform/registry", () => {
  const tool = (id: string, execution: string, title: string) => ({
    id,
    execution,
    category: "to-pdf",
    capabilities: [1],
    title: { vi: title, en: title },
    description: { vi: "", en: "" },
    aliases: { vi: [], en: [] },
    accept: [".docx"],
    icon: id === "word" ? FileText : Files,
    Component: () => <h1>{title}</h1>,
  });
  return {
    tools: [tool("word", "server", "Word sang PDF"), tool("local", "local", "Tại máy")],
    missingTools: [tool("repair", "server", "Sửa tệp lỗi")],
  };
});

const request = {
  tool: { vi: "Word sang PDF", en: "Word to PDF" },
  files: [{ id: "f", name: "Hợp đồng.docx", blob: new Blob(["12345"]) }],
};

async function start(hash = "") {
  vi.resetModules();
  window.location.hash = hash;
  const { App } = await import("./App");
  const { privacyPolicy } = await import("../platform/instance");
  const user = userEvent.setup();
  render(<App />);
  return { user, privacyPolicy };
}
const localOnly = () => screen.getByRole("switch", { name: /Chỉ xử lý trên máy này/ });

describe("privacy", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    localStorage.clear();
    document.head.querySelectorAll("meta[data-local-only]").forEach((tag) => tag.remove());
  });

  it("wakes the server as soon as the app is opened", async () => {
    vi.resetModules();
    window.location.hash = "";
    const { serverTransport } = await import("../platform/instance");
    const leave = vi.fn();
    const prewarm = vi.spyOn(serverTransport, "prewarm").mockReturnValue(leave);
    const { App } = await import("./App");
    const { unmount } = render(<App />);
    expect(prewarm).toHaveBeenCalledOnce();
    unmount();
    expect(leave).toHaveBeenCalledOnce();
  });

  it("asks before files leave the device, naming the tool and every file", async () => {
    const { user, privacyPolicy } = await start();
    const files = [...request.files, { id: "f", name: "Phụ lục.docx", blob: new Blob(["1"]) }];
    let grant!: Promise<unknown>;
    act(() => {
      grant = privacyPolicy.requestUpload({ ...request, files });
    });
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Word sang PDF");
    expect(dialog).toHaveTextContent("Hợp đồng.docx");
    expect(dialog).toHaveTextContent("Phụ lục.docx");
    expect(dialog).toHaveTextContent("chậm nhất sau 10 phút");
    expect(dialog).not.toHaveTextContent("Mật khẩu");
    await user.click(within(dialog).getByRole("button", { name: "Tải lên và xử lý" }));
    await expect(grant).resolves.toBeDefined();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("says when a password is sent along", async () => {
    const { privacyPolicy } = await start();
    act(() => {
      privacyPolicy.requestUpload({ ...request, hasPassword: true }).catch(() => {});
    });
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Mật khẩu bạn nhập cũng được gửi kèm");
  });

  it("explains a direct link to a tool that this website cannot offer", async () => {
    await start("#/repair");
    expect(await screen.findByRole("heading", { level: 1, name: "Sửa tệp lỗi" })).toBeInTheDocument();
    expect(screen.getByText(/không có máy chủ/)).toBeInTheDocument();
  });

  it("sends nothing when the user cancels or presses Escape", async () => {
    const { user, privacyPolicy } = await start();
    for (const refuse of [
      () => user.click(screen.getByRole("button", { name: "Hủy" })),
      () => user.keyboard("{Escape}"),
    ]) {
      let grant!: Promise<unknown>;
      act(() => {
        grant = privacyPolicy.requestUpload(request);
        grant.catch(() => {});
      });
      await screen.findByRole("alertdialog");
      await refuse();
      await expect(grant).rejects.toMatchObject({ code: "cancelled" } satisfies Partial<JobError>);
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    }
  });

  it("local-only mode is kept, hides upload tools and refuses uploads without asking", async () => {
    const { user, privacyPolicy } = await start("#/privacy");
    await user.click(localOnly());
    expect(localOnly()).toBeChecked();
    expect(localStorage.getItem("pdf-tools.local-only")).toBe("true");
    await expect(privacyPolicy.requestUpload(request)).rejects.toMatchObject({ code: "local-only" });
    expect(screen.queryByRole("alertdialog")).toBeNull();

    await act(async () => {
      window.location.hash = "";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(await screen.findByRole("link", { name: /Tại máy/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Word sang PDF/ })).toBeNull();
    expect(screen.getByText(/1 công cụ cần tải tệp lên đang được ẩn/)).toBeInTheDocument();
  });

  it("explains a direct link to a hidden tool", async () => {
    localStorage.setItem("pdf-tools.local-only", "true");
    await start("#/word");
    expect(await screen.findByRole("heading", { level: 1, name: "Word sang PDF" })).toBeInTheDocument();
    expect(screen.getByText(/Công cụ này cần tải tệp lên/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mở phần Quyền riêng tư" })).toHaveAttribute("href", "#/privacy");
  });

  it("follows another tab that turns the mode on", async () => {
    const { privacyPolicy } = await start("#/privacy");
    const upload = privacyPolicy.requestUpload(request);
    upload.catch(() => {});
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    localStorage.setItem("pdf-tools.local-only", "true");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "pdf-tools.local-only", newValue: "true" }));
    });
    await expect(upload).rejects.toMatchObject({ code: "local-only" });
    expect(privacyPolicy.blocked.aborted).toBe(true);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(localOnly()).toBeChecked();
  });

  it("asks for a reload to turn the mode off, because the browser keeps blocking until then", async () => {
    localStorage.setItem("pdf-tools.local-only", "true");
    const { user } = await start("#/privacy");
    expect(localOnly()).toBeChecked();
    await user.click(localOnly());
    expect(localOnly()).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Tải lại trang");
    expect(localStorage.getItem("pdf-tools.local-only")).toBeNull();
    await user.click(localOnly());
    expect(screen.queryByText(/Tải lại trang để/)).toBeNull();
  });
});
