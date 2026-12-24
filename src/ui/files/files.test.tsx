import { createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../test/render";
import { FileList, type FileListItem } from "./FileList";
import { FilePicker } from "./FilePicker";
import { sortFiles, splitName } from "./fileRules";

afterEach(() => vi.unstubAllGlobals());

const pdf = new File(["1234"], "a.pdf", { type: "application/pdf" });
const upper = new File(["1"], "B.PDF");
const text = new File(["1"], "notes.txt", { type: "text/plain" });
const big = new File(["123456789"], "big.pdf", { type: "application/pdf" });

describe("sortFiles", () => {
  const rules = { accept: [".pdf"], maxBytes: 8 };
  it("keeps valid files and gives a reason for each of the others", () => {
    expect(sortFiles([pdf, text, upper, big], { ...rules, multiple: true })).toEqual({
      accepted: [pdf, upper],
      rejected: [
        { file: text, reason: "type" },
        { file: big, reason: "size" },
      ],
    });
  });
  it("matches types with wildcards", () => {
    const image = new File([], "x", { type: "image/png" });
    expect(sortFiles([image], { accept: ["image/*"], multiple: true }).accepted).toEqual([image]);
  });
  it("reports extra files instead of dropping them silently", () => {
    expect(sortFiles([pdf, upper], { ...rules, multiple: false })).toEqual({
      accepted: [pdf],
      rejected: [{ file: upper, reason: "count" }],
    });
  });
});

describe("splitName", () => {
  it.each([
    ["Hợp đồng thuê nhà 2026.pdf", ["Hợp đồng thuê nh", "à 2026.pdf"]],
    ["a.pdf", ["", "a.pdf"]],
    ["no extension at all here", ["no extension at al", "l here"]],
  ])("keeps the ending of %j", (name, parts) => {
    expect(splitName(name).join("")).toBe(name);
    expect(splitName(name)).toEqual(parts);
  });
});

function picker(props: Partial<Parameters<typeof FilePicker>[0]> = {}) {
  const onFiles = vi.fn();
  const view = renderUi(
    <FilePicker
      accept={[".pdf"]}
      maxBytes={8}
      multiple
      limits="PDF, up to 8 B"
      describeRejection={({ file, reason }) => `${file.name}: ${reason}`}
      onFiles={onFiles}
      {...props}
    />,
  );
  return { ...view, onFiles };
}

const transfer = (...files: File[]) => ({ files, types: ["Files"] });

describe("FilePicker", () => {
  it("accepts chosen files, keeps the valid ones and names the rest", async () => {
    const { container, onFiles } = picker();
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(input).toHaveAttribute("accept", ".pdf");
    fireEvent.change(input, { target: { files: [pdf, text] } });
    expect(onFiles).toHaveBeenCalledWith([pdf]);
    expect(screen.getByRole("alert")).toHaveTextContent("notes.txt: type");
    expect(screen.getByRole("button", { name: "Choose files" })).toHaveAccessibleDescription(
      "PDF, up to 8 B",
    );
  });

  it("accepts a drop anywhere in the window and shows it", () => {
    const { onFiles } = picker();
    fireEvent.dragEnter(document.body, { dataTransfer: transfer() });
    expect(screen.getByText("Drop to open")).toBeInTheDocument();
    fireEvent.drop(document.body, { dataTransfer: transfer(pdf) });
    expect(screen.queryByText("Drop to open")).toBeNull();
    expect(onFiles).toHaveBeenCalledWith([pdf]);
  });

  it("ignores dragged text and hides the overlay when the drag leaves", () => {
    picker();
    fireEvent.dragEnter(document.body, { dataTransfer: { files: [], types: ["text/plain"] } });
    expect(screen.queryByText("Drop to open")).toBeNull();
    fireEvent.dragEnter(document.body, { dataTransfer: transfer() });
    fireEvent.dragLeave(document.body, { dataTransfer: transfer() });
    expect(screen.queryByText("Drop to open")).toBeNull();
  });

  it("accepts pasted files and leaves pasted text alone", () => {
    const { onFiles } = picker();
    fireEvent.paste(document.body, { clipboardData: transfer(pdf) });
    expect(onFiles).toHaveBeenCalledWith([pdf]);
    const event = createEvent.paste(document.body, { clipboardData: { files: [], types: ["text/plain"] } });
    fireEvent(document.body, event);
    expect(event.defaultPrevented).toBe(false);
    expect(onFiles).toHaveBeenCalledOnce();
  });

  it("does nothing while disabled", () => {
    const { onFiles } = picker({ isDisabled: true });
    fireEvent.drop(document.body, { dataTransfer: transfer(pdf) });
    fireEvent.paste(document.body, { clipboardData: transfer(pdf) });
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("collapses to an add button that still takes drops", () => {
    const { onFiles } = picker({ isCollapsed: true });
    expect(screen.getByRole("button", { name: "Add files" })).toBeInTheDocument();
    expect(screen.queryByText("or paste a file")).toBeNull();
    fireEvent.drop(document.body, { dataTransfer: transfer(pdf) });
    expect(onFiles).toHaveBeenCalledWith([pdf]);
  });
});

const items: FileListItem[] = [
  { id: "1", name: "Contract.pdf", detail: "8 pages" },
  { id: "2", name: "Appendix.pdf", detail: "12 pages" },
  { id: "3", name: "Minutes.pdf", problem: "This file has a password." },
];

describe("FileList", () => {
  it("moves with the up and down buttons and stops at the ends", async () => {
    const onMove = vi.fn();
    const { user } = renderUi(<FileList items={items} onMove={onMove} onRemove={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Move Contract.pdf up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Minutes.pdf down" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move Appendix.pdf up" }));
    expect(onMove).toHaveBeenCalledWith(1, 0);
    expect(screen.getByText("Appendix.pdf is at position 1 of 3.")).toBeInTheDocument();
  });

  it("shows a reason on the row that failed", () => {
    renderUi(<FileList items={items} onRemove={vi.fn()} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[2]).toHaveTextContent("This file has a password.");
    expect(screen.queryByRole("button", { name: /Drag/ })).toBeNull();
  });

  it("removes directly on wide screens and from the menu on small ones", async () => {
    const onRemove = vi.fn();
    const wide = renderUi(<FileList items={items} onRemove={onRemove} />);
    await wide.user.click(screen.getByRole("button", { name: "Remove Contract.pdf" }));
    expect(onRemove).toHaveBeenCalledWith("1");
    wide.unmount();

    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { user } = renderUi(<FileList items={items} onRemove={onRemove} />);
    expect(screen.queryByRole("button", { name: "Remove Contract.pdf" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "More actions for Appendix.pdf" }));
    await user.click(await screen.findByRole("menuitem", { name: "Remove file" }));
    expect(onRemove).toHaveBeenLastCalledWith("2");
  });

  it("keeps focus in the list after a removal", async () => {
    const { user, rerender } = renderUi(<FileList items={items} onRemove={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Remove Appendix.pdf" }));
    rerender(<FileList items={[items[0]!, items[2]!]} onRemove={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove Minutes.pdf" })).toHaveFocus(),
    );
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
  });
});
