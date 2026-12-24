import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Undo2 } from "lucide-react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderUi } from "../test/render";
import { Button } from "./Button";
import { Checkbox, Switch } from "./Checkbox";
import { Dialog } from "./Dialog";
import { IconButton } from "./IconButton";
import { Menu } from "./Menu";
import { NumberField } from "./NumberField";
import { PageRangeField } from "./PageRangeField";
import { Progress } from "./Progress";
import { Segmented } from "./Segmented";
import { Select } from "./Select";
import { SettingsPanel } from "./SettingsPanel";
import { StatusLine } from "./StatusLine";
import { TextField } from "./TextField";

function stubWidth(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width <= Number(/max-width: ([\d.]+)px/.exec(query)?.[1] ?? -1),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
afterEach(() => vi.unstubAllGlobals());

describe("Button", () => {
  it("runs with Enter and Space", async () => {
    const onPress = vi.fn();
    const { user } = renderUi(<Button onPress={onPress}>Merge PDF</Button>);
    await user.tab();
    await user.keyboard("{Enter} ");
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it("is a real download link when it has an address", () => {
    renderUi(
      <Button href="blob:x" download="a.pdf">
        Download
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Download" });
    expect(link).toHaveAttribute("href", "blob:x");
    expect(link).toHaveAttribute("download", "a.pdf");
  });
});

describe("IconButton", () => {
  it("has a name, and shows it as a tooltip on focus", async () => {
    const { user } = renderUi(<IconButton label="Undo" icon={Undo2} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Undo");
  });
});

describe("TextField", () => {
  it("links the label, help and error to the input", () => {
    renderUi(
      <TextField label="File name" value="" onChange={() => undefined} help="Optional" error="Enter a name." />,
    );
    const input = screen.getByRole("textbox", { name: "File name" });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Enter a name\./);
  });
});

function Margin({ onChange }: { onChange?: (value: number) => void }) {
  const [value, setValue] = useState(10);
  return (
    <NumberField
      label="Margin (mm)"
      value={value}
      min={0}
      max={50}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("NumberField", () => {
  it("steps by 1, by 10 with Shift, and stops at the limits", async () => {
    const { user } = renderUi(<Margin />);
    const input = screen.getByRole("spinbutton", { name: "Margin (mm)" });
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(input).toHaveValue("11");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(input).toHaveValue("1");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(input).toHaveValue("0");
    await user.click(screen.getByRole("button", { name: "Increase Margin (mm)" }));
    expect(input).toHaveValue("1");
  });

  it("reports only valid numbers and explains the limits after leaving the field", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(<Margin onChange={onChange} />);
    const input = screen.getByRole("spinbutton");
    await user.clear(input);
    await user.type(input, "60");
    expect(onChange).toHaveBeenLastCalledWith(6);
    expect(input).toBeValid();
    await user.tab();
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/from 0 to 50/);
    await user.clear(input);
    await user.type(input, "2,5");
    await user.tab();
    expect(input).toBeValid();
    expect(input).toHaveValue("2.5");
    expect(onChange).toHaveBeenLastCalledWith(2.5);
  });
});

describe("PageRangeField", () => {
  function Range() {
    const [value, setValue] = useState("1-3, 8");
    return <PageRangeField label="Pages" value={value} onChange={setValue} pageCount={9} />;
  }
  it("shows the count, then an error that names the missing page", async () => {
    const { user } = renderUi(<Range />);
    const input = screen.getByRole("textbox", { name: "Pages" });
    expect(input).toHaveAccessibleDescription("4 pages");
    await user.type(input, ", 12");
    expect(input).toHaveAccessibleDescription(/Page 12 does not exist/);
    expect(input).toHaveAttribute("inputmode", "text");
  });
});

describe("Segmented", () => {
  it("is a radio group that moves with the arrow keys", async () => {
    const onChange = vi.fn();
    const { user } = renderUi(
      <Segmented
        label="How to combine"
        value="append"
        onChange={onChange}
        options={[
          { id: "append", label: "One after another" },
          { id: "mix", label: "Alternate" },
        ]}
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "How to combine" })).toBeInTheDocument();
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("mix");
  });
});

const sizes = Array.from({ length: 8 }, (_, index) => ({ id: `s${index}`, label: `Size ${index}` }));

describe("Select", () => {
  it.each([360, 1440])("chooses with the keyboard and returns focus at %i", async (width) => {
    stubWidth(width);
    const onChange = vi.fn();
    const { user } = renderUi(
      <Select label="Paper" options={sizes} value="s0" onChange={onChange} />,
    );
    const trigger = screen.getByRole("button", { name: /Paper/ });
    act(() => trigger.focus());
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("s1");
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("Checkbox and Switch", () => {
  it("toggle with Space and describe themselves", async () => {
    const onCheck = vi.fn();
    const onSwitch = vi.fn();
    const { user } = renderUi(
      <>
        <Checkbox label="Fast web view" isSelected={false} onChange={onCheck} />
        <Switch label="This device only" help="Hides uploads." isSelected onChange={onSwitch} />
      </>,
    );
    await user.tab();
    await user.keyboard(" ");
    await user.tab();
    await user.keyboard(" ");
    expect(onCheck).toHaveBeenCalledWith(true);
    expect(onSwitch).toHaveBeenCalledWith(false);
    expect(screen.getByRole("switch")).toHaveAccessibleName("This device only");
    expect(screen.getByRole("switch")).toHaveAccessibleDescription("Hides uploads.");
  });
});

describe("Menu", () => {
  it("updates while open when a section and its item have the same id", async () => {
    const menu = (label: string) => (
      <Menu
        trigger={<Button>More</Button>}
        title="More"
        sections={[{ id: "pin", items: [{ id: "pin", label }] }]}
      />
    );
    const { user, rerender } = renderUi(menu("Ghim"));
    await user.click(screen.getByRole("button", { name: "More" }));
    rerender(menu("Pin"));
    expect(screen.getByRole("menuitem", { name: "Pin" })).toBeInTheDocument();
  });

  const items = (count: number, onAction = vi.fn()) =>
    Array.from({ length: count }, (_, index) => ({
      id: `i${index}`,
      label: `Item ${index}`,
      onAction,
    }));

  it.each([
    [360, 7, true],
    [360, 6, false],
    [1440, 7, false],
  ])("at %i with %i items uses a sheet: %s", async (width, count, sheet) => {
    stubWidth(width);
    const { user } = renderUi(
      <Menu trigger={<Button>More</Button>} title="More" sections={[{ id: "a", items: items(count) }]} />,
    );
    const trigger = screen.getByRole("button", { name: "More" });
    await user.click(trigger);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "More" }) !== null).toBe(sheet);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("runs an action, exposes links and marks the current choice", async () => {
    const onAction = vi.fn();
    const onChange = vi.fn();
    const { user } = renderUi(
      <Menu
        trigger={<Button>Menu</Button>}
        title="Menu"
        sections={[
          { id: "main", items: [{ id: "all", label: "All tools", href: "#/" }, ...items(1, onAction)] },
          {
            id: "language",
            title: "Language",
            selection: { value: "vi", onChange },
            items: [
              { id: "vi", label: "Tiếng Việt" },
              { id: "en", label: "English" },
            ],
          },
        ]}
      />,
    );
    await user.click(screen.getByRole("button"));
    expect(await screen.findByRole("menuitem", { name: "All tools" })).toHaveAttribute("href", "#/");
    expect(screen.getByRole("menuitemradio", { name: "Tiếng Việt" })).toBeChecked();
    await user.click(screen.getByRole("menuitemradio", { name: "English" }));
    expect(onChange).toHaveBeenCalledWith("en");
    await user.click(screen.getByRole("button", { name: "Menu" }));
    await user.click(await screen.findByRole("menuitem", { name: "Item 0" }));
    expect(onAction).toHaveBeenCalledOnce();
  });
});

function DialogHost() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onPress={() => setOpen(true)}>Open</Button>
      <Dialog title="Move pages" isOpen={open} onOpenChange={setOpen} footer={<Button>Move</Button>}>
        <TextField label="After" value="" onChange={() => undefined} />
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("traps focus, closes with Escape and the close button, and returns focus", async () => {
    const { user } = renderUi(<DialogHost />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "Move pages" });
    for (let index = 0; index < 5; index += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe("SettingsPanel", () => {
  const panel = (
    <SettingsPanel title="Text" more={<p>Rare option</p>}>
      <p>Size</p>
    </SettingsPanel>
  );

  it("is a side panel from 1024 and hides rare options until asked", async () => {
    stubWidth(1440);
    const { user } = renderUi(panel);
    expect(screen.getByRole("complementary", { name: "Text" })).toHaveTextContent("Size");
    expect(screen.queryByText("Rare option")).not.toBeVisible();
    await user.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByText("Rare option")).toBeVisible();
  });

  it("is a sheet below 1024 and returns focus to its button", async () => {
    stubWidth(1000);
    const { user } = renderUi(panel);
    expect(screen.queryByText("Size")).toBeNull();
    const opener = screen.getByRole("button", { name: "Options" });
    await user.click(opener);
    expect(await screen.findByRole("dialog", { name: "Text" })).toHaveTextContent("Size");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe("Progress", () => {
  it("shows a percentage only when it is real", () => {
    const { rerender } = renderUi(<Progress label="Merging file 2 of 3" value={58} />);
    const bar = screen.getByRole("progressbar", { name: "Merging file 2 of 3" });
    expect(bar).toHaveAttribute("aria-valuenow", "58");
    expect(screen.getByText("58%")).toBeInTheDocument();
    rerender(<Progress label="Saving" value={null} />);
    expect(screen.getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
    expect(screen.queryByText(/%/)).toBeNull();
  });
});

describe("StatusLine", () => {
  it("announces politely, or as an alert for errors, and keeps its action", () => {
    const onUndo = vi.fn();
    const { rerender } = renderUi(
      <StatusLine text="3 pages deleted." action={{ label: "Undo", onAction: onUndo }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("3 pages deleted.");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledOnce();
    rerender(<StatusLine tone="error" text="Keep at least one page." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Keep at least one page.");
  });
});
