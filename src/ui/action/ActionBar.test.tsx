import { act, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../test/render";
import { ActionBar, type ActionBarState } from "./ActionBar";

const ready = (extra: object = {}): ActionBarState => ({
  kind: "ready",
  action: { label: "Merge PDF", onAction: vi.fn() },
  ...extra,
});

afterEach(() => vi.useRealTimers());

describe("ActionBar", () => {
  it("stays enabled and says what is missing", async () => {
    const onAction = vi.fn();
    const { user } = renderUi(
      <ActionBar
        state={{
          kind: "ready",
          action: { label: "Merge PDF", onAction },
          missing: "Add at least one more file to merge.",
        }}
      />,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    const button = screen.getByRole("button", { name: "Merge PDF" });
    expect(button).toBeEnabled();
    await user.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent("Add at least one more file to merge.");
    expect(onAction).not.toHaveBeenCalled();
  });

  it("moves focus to Cancel, back to the action, and to the result", async () => {
    const processing = (value: number | null): ActionBarState => ({
      kind: "processing",
      label: "Merging file 2 of 3",
      value,
      onCancel: () => undefined,
    });
    let set!: (state: ActionBarState) => void;
    function Host() {
      const [state, setState] = useState<ActionBarState>(ready());
      set = setState;
      return <ActionBar state={state} />;
    }
    const { user } = renderUi(<Host />);
    await user.click(screen.getByRole("button", { name: "Merge PDF" }));
    act(() => set(processing(10)));
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    act(() => set(ready({ status: { text: "Cancelled." } })));
    expect(screen.getByRole("button", { name: "Merge PDF" })).toHaveFocus();
    act(() => set(processing(10)));
    act(() =>
      set({
        kind: "done",
        title: "3 files merged",
        detail: "Contract_merged.pdf, 8.1 MB",
        download: { label: "Download", href: "blob:x", fileName: "Contract_merged.pdf" },
      }),
    );
    expect(screen.getByRole("heading", { name: "3 files merged" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
      "download",
      "Contract_merged.pdf",
    );
  });

  it("does not take focus from elsewhere when an error appears", () => {
    const { rerender } = renderUi(
      <>
        <input aria-label="other" />
        <ActionBar state={ready()} />
      </>,
    );
    screen.getByLabelText("other").focus();
    rerender(
      <>
        <input aria-label="other" />
        <ActionBar state={{ kind: "error", title: "Cannot open", detail: "It has a password.", actions: [] }} />
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Cannot openIt has a password.");
    expect(screen.getByLabelText("other")).toHaveFocus();
  });

  it("announces progress at the start and about every quarter, not every step", () => {
    const at = (value: number) => (
      <ActionBar state={{ kind: "processing", label: `Page ${value}`, value, onCancel: vi.fn() }} />
    );
    const { rerender } = renderUi(at(1));
    const seen = new Set([screen.getByRole("status").textContent]);
    for (let value = 2; value <= 100; value += 1) {
      rerender(at(value));
      seen.add(screen.getByRole("status").textContent);
    }
    expect([...seen]).toEqual(["Page 1 1%", "Page 25 25%", "Page 50 50%", "Page 75 75%", "Page 100 100%"]);
  });

  it("lists failed files with reasons and can retry them", async () => {
    const onRetry = vi.fn();
    const { user } = renderUi(
      <ActionBar
        state={{
          kind: "partial",
          title: "4 files done, 1 failed",
          failures: [{ id: "x", name: "Appendix.pdf", reason: "It has a password." }],
          download: { label: "Download all (ZIP)", href: "blob:z", fileName: "files.zip" },
          retry: { label: "Retry failed files", onAction: onRetry },
        }}
      />,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent("Appendix.pdfIt has a password.");
    await user.click(screen.getByRole("button", { name: "Retry failed files" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("describes the upload button with the consent text and preselects nothing", () => {
    renderUi(
      <ActionBar
        state={{
          kind: "consent",
          text: "This needs to upload Contract.docx (2.4 MB).",
          learnMore: { label: "Learn more", href: "#/privacy" },
          action: { label: "Upload and convert to PDF", onAction: vi.fn() },
        }}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Upload and convert to PDF" }),
    ).toHaveAccessibleDescription("This needs to upload Contract.docx (2.4 MB).");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows the waking server after 3 s, counts, and offers a way out after 90 s", () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    renderUi(
      <ActionBar
        state={{
          kind: "waking",
          title: "Starting the server",
          detail: "Your file has not been sent.",
          startedAt: Date.now(),
          onCancel: vi.fn(),
          retry: { label: "Try again", onAction: onRetry },
          useBrowser: { label: "Use this device instead", onAction: vi.fn() },
        }}
      />,
    );
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryByText("Starting the server")).toBeNull();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByText("Starting the server")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(20_600));
    expect(screen.getByText("0:24")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    act(() => vi.advanceTimersByTime(66_000));
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use this device instead" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("shows at once when the wait began before the screen was mounted", () => {
    renderUi(
      <ActionBar
        state={{
          kind: "waking",
          title: "Starting the server",
          detail: "Your file has not been sent.",
          startedAt: Date.now() - 24_000,
          onCancel: vi.fn(),
          retry: { label: "Try again", onAction: vi.fn() },
        }}
      />,
    );
    expect(screen.getByText("Starting the server")).toBeInTheDocument();
    expect(screen.getByText("0:24")).toBeInTheDocument();
  });
});
