import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Image, Type } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../test/render";
import { BottomBar } from "./BottomBar";
import { EditorLayout } from "./EditorLayout";
import { PageGridLayout } from "./PageGridLayout";
import { SimpleToolLayout } from "./SimpleToolLayout";
import { ToolHeader } from "./ToolHeader";

afterEach(() => vi.unstubAllGlobals());

function stubWidth(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width <= Number(/max-width: ([\d.]+)px/.exec(query)?.[1] ?? -1),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe("ToolHeader", () => {
  it("goes back, pins, undoes and redoes", async () => {
    const onPin = vi.fn();
    const undo = vi.fn();
    const { user } = renderUi(
      <ToolHeader
        title="Organize pages"
        pin={{ isPinned: false, onChange: onPin }}
        history={{ canUndo: true, canRedo: false, onUndo: undo, onRedo: vi.fn() }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Organize pages" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to all tools" })).toHaveAttribute("href", "#/");
    await user.click(screen.getByRole("button", { name: "Pin tool" }));
    expect(onPin).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button", { name: "Redo" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledOnce();
  });

  it("on phones with undo and redo keeps the pin in the menu, so the title has room", async () => {
    stubWidth(360);
    const onPin = vi.fn();
    const { user } = renderUi(
      <ToolHeader
        title="Organize pages"
        pin={{ isPinned: false, onChange: onPin }}
        history={{ canUndo: true, canRedo: false, onUndo: vi.fn(), onRedo: vi.fn() }}
        menu={[{ id: "a", items: [{ id: "x", label: "Restore" }] }]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Pin tool" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin tool" }));
    expect(onPin).toHaveBeenCalledWith(true);
  });

  it("undoes with Ctrl+Z and redoes with Shift+Ctrl+Z, but not inside a text field", async () => {
    const history = { canUndo: true, canRedo: true, onUndo: vi.fn(), onRedo: vi.fn() };
    const { user } = renderUi(
      <>
        <ToolHeader title="Organize pages" history={history} />
        <input aria-label="name" />
      </>,
    );
    await user.keyboard("{Control>}z{/Control}");
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(history.onUndo).toHaveBeenCalledOnce();
    expect(history.onRedo).toHaveBeenCalledOnce();
    screen.getByLabelText("name").focus();
    await user.keyboard("{Control>}z{/Control}");
    expect(history.onUndo).toHaveBeenCalledOnce();
  });
});

describe("BottomBar", () => {
  it("steps aside for the on-screen keyboard and keeps Done", async () => {
    const viewport = Object.assign(new EventTarget(), { height: 740, offsetTop: 0 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 740);
    const { user } = renderUi(
      <>
        <input aria-label="name" />
        <BottomBar>
          <button>Merge PDF</button>
        </BottomBar>
      </>,
    );
    const input = screen.getByLabelText("name");
    input.focus();
    act(() => {
      viewport.height = 420;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByText("Merge PDF")).not.toBeVisible();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(input).not.toHaveFocus();
    act(() => {
      viewport.height = 740;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByText("Merge PDF")).toBeVisible();
  });
});

describe("SimpleToolLayout", () => {
  it("has a description while empty, and the action after the content once there are files", () => {
    const { rerender } = renderUi(
      <SimpleToolLayout title="Merge PDF" description="Combine PDF files" isEmpty>
        picker
      </SimpleToolLayout>,
    );
    expect(screen.getByText("Combine PDF files")).toBeInTheDocument();
    rerender(
      <SimpleToolLayout
        title="Merge PDF"
        description="Combine PDF files"
        summary="3 files, 24 pages"
        action={<button>Merge</button>}
      >
        <button>row</button>
      </SimpleToolLayout>,
    );
    expect(screen.queryByText("Combine PDF files")).toBeNull();
    expect(screen.getByText("3 files, 24 pages")).toBeInTheDocument();
    const buttons = within(screen.getByRole("main")).getAllByRole("button");
    expect(buttons.at(-1)).toHaveTextContent("Merge");
  });
});

describe("PageGridLayout", () => {
  const layout = (
    <PageGridLayout
      header={<ToolHeader title="Organize pages" />}
      summary="Contract.pdf, 24 pages"
      grid={<p>grid</p>}
      selectionActions={[{ id: "all", label: "Select all", onAction: vi.fn() }]}
      settings={<p>File name</p>}
      action={<button>Save PDF</button>}
    />
  );
  it("puts actions and settings in a side panel from 1024", () => {
    stubWidth(1440);
    renderUi(layout);
    const panel = screen.getByRole("complementary", { name: "Options" });
    expect(within(panel).getByRole("button", { name: "Select all" })).toBeInTheDocument();
    expect(within(panel).getByText("File name")).toBeInTheDocument();
    expect(within(panel).getByText("Save PDF")).toBeInTheDocument();
  });
  it("puts actions in a bottom bar and settings in a sheet below 1024", async () => {
    stubWidth(360);
    const { user } = renderUi(layout);
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("button", { name: "Select all" })).toBeInTheDocument();
    expect(screen.queryByText("File name")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Options" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("File name");
  });
});

describe("EditorLayout", () => {
  const tools = [
    { id: "text", label: "Text", icon: Type },
    { id: "image", label: "Image", icon: Image },
    { id: "a", label: "Shape", icon: Image },
    { id: "b", label: "Link", icon: Image },
    { id: "c", label: "Note", icon: Image },
    { id: "d", label: "Stamp", icon: Image },
  ];
  const editor = (onToolChange = vi.fn(), isEditing = true) => (
    <EditorLayout
      header={<ToolHeader title="Edit PDF" />}
      tools={tools}
      activeTool="text"
      onToolChange={onToolChange}
      thumbnails={<p>thumbnails</p>}
      properties={isEditing ? { title: "Text", content: <p>Font size</p>, onClose: vi.fn() } : null}
      page={{ current: 3, count: 24 }}
      zoom={{ percent: 100, onZoomIn: vi.fn(), onZoomOut: vi.fn() }}
    >
      <p>page</p>
    </EditorLayout>
  );

  it("shows both side panels at 1440 and collapses them", async () => {
    stubWidth(1440);
    const { user } = renderUi(editor());
    expect(screen.getByText("thumbnails")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Text" })).toHaveTextContent("Font size");
    await user.click(screen.getByRole("button", { name: "Pages", expanded: true }));
    expect(screen.queryByText("thumbnails")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Properties", expanded: true }));
    expect(screen.queryByText("Font size")).toBeNull();
  });

  it("marks the active tool and changes it with arrows", async () => {
    stubWidth(1440);
    const onToolChange = vi.fn();
    const { user } = renderUi(editor(onToolChange));
    const active = screen.getByRole("radio", { name: "Text" });
    expect(active).toBeChecked();
    act(() => active.focus());
    await user.keyboard("{ArrowRight}{Enter}");
    expect(onToolChange).toHaveBeenCalledWith("image");
  });

  it("at 360 keeps four tools, puts the rest in a menu, and opens pages from the page number", async () => {
    stubWidth(360);
    const onToolChange = vi.fn();
    const { user } = renderUi(editor(onToolChange));
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Stamp" }));
    expect(onToolChange).toHaveBeenCalledWith("d");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Page 3 of 24" }));
    expect(await screen.findByRole("dialog", { name: "Pages" })).toHaveTextContent("thumbnails");
  });

  const simple = (width: number, onChange = vi.fn()) => {
    stubWidth(width);
    return renderUi(
      <EditorLayout
        header={<ToolHeader title="Crop PDF" />}
        thumbnails={<p>thumbnails</p>}
        settings={{ title: "Options", content: <p>Margins</p> }}
        action={<button type="button">Crop</button>}
        page={{ current: 1, count: 3, onChange }}
        zoom={{ percent: 100, onZoomIn: vi.fn(), onZoomOut: vi.fn() }}
      >
        <p>page</p>
      </EditorLayout>,
    );
  };

  it("without tools shows the settings and the action, and steps through the pages", async () => {
    const onChange = vi.fn();
    const { user } = simple(1440, onChange);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByRole("complementary", { name: "Options" })).toHaveTextContent("MarginsCrop");
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("without tools at 360 keeps the action in view and the settings in a sheet", async () => {
    const { user } = simple(360);
    expect(screen.getByRole("button", { name: "Crop" })).toBeVisible();
    expect(screen.queryByText("Margins")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Options" }));
    expect(await screen.findByRole("dialog", { name: "Options" })).toHaveTextContent("Margins");
  });

  it("at 360 shows properties in a non-modal sheet only while something is selected", () => {
    stubWidth(360);
    const { rerender } = renderUi(editor());
    expect(screen.getByRole("region", { name: "Text" })).toHaveTextContent("Font size");
    expect(screen.getByText("page")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    rerender(editor(vi.fn(), false));
    expect(screen.queryByRole("region", { name: "Text" })).toBeNull();
  });
});
