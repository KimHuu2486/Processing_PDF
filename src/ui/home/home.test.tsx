import { screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { galleryCategories, galleryTools } from "../gallery/tools";
import { AppHeader } from "../shell/AppHeader";
import { renderUi } from "../test/render";
import { HomeScreen } from "./HomeScreen";

const categories = galleryCategories("en");

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as never;
});

function home(props: Partial<Parameters<typeof HomeScreen>[0]> = {}) {
  return (
    <HomeScreen
      title="PDF tools"
      openLabel="Open file"
      tools={galleryTools("en")}
      categories={categories}
      recent={[]}
      onOpenFiles={() => undefined}
      {...props}
    />
  );
}

describe("HomeScreen", () => {
  it("lists every tool as a link under its category and no empty groups", () => {
    renderUi(home());
    expect(screen.getAllByRole("link")).toHaveLength(44);
    const organize = screen.getByRole("region", { name: "Organize pages" });
    expect(within(organize).getByRole("link", { name: /Merge PDF/ })).toHaveAttribute("href", "#/merge");
    expect(screen.queryByRole("heading", { name: "Pinned" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Recent" })).toBeNull();
  });

  it("puts pinned tools and at most four known recent tools first", () => {
    renderUi(
      home({
        tools: galleryTools("en", ["crop"]),
        recent: ["merge", "gone", "split", "rotate", "sign", "edit"],
      }),
    );
    const headings = screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent);
    expect(headings.slice(0, 3)).toEqual(["Pinned", "Recent", "Organize pages"]);
    expect(within(screen.getByRole("region", { name: "Pinned" })).getAllByRole("link")).toHaveLength(1);
    expect(within(screen.getByRole("region", { name: "Recent" })).getAllByRole("link")).toHaveLength(4);
  });

  it("jumps to a category without hiding the others", async () => {
    const { user } = renderUi(home());
    const nav = screen.getByRole("navigation", { name: "Tool categories" });
    await user.click(within(nav).getByRole("button", { name: "Security" }));
    expect(screen.getByRole("heading", { name: "Security" })).toHaveFocus();
    expect(screen.getAllByRole("link")).toHaveLength(44);
  });

  it("replaces the sections with one flat list while searching", async () => {
    const { user } = renderUi(home());
    const input = screen.getByRole("combobox", { name: "Search tools" });
    await user.type(input, "word");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveAttribute("href", "#/word-to-pdf");
    expect(input).toHaveAttribute("aria-activedescendant", options[0]!.id);
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", options[1]!.id);
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(input).toHaveAttribute("aria-activedescendant", options.at(-1)!.id);
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("");
    expect(screen.getByRole("heading", { name: "Security" })).toBeInTheDocument();
  });

  it("opens the first result with Enter", async () => {
    const opened: string[] = [];
    const { user } = renderUi(home());
    await user.click(screen.getByRole("combobox"));
    document.addEventListener(
      "click",
      (event) => {
        opened.push((event.target as HTMLElement).closest("a")!.getAttribute("href")!);
        event.preventDefault();
      },
      { once: true },
    );
    await user.keyboard("gop pdf{Enter}");
    expect(opened).toEqual(["#/merge"]);
  });

  it("explains an empty result and offers to clear it", async () => {
    const { user } = renderUi(home());
    await user.type(screen.getByRole("combobox"), "xyzzy");
    expect(screen.getByText("No tools match “xyzzy”")).toBeInTheDocument();
    const [clear] = screen.getAllByRole("button", { name: "Clear search" });
    await user.click(clear!);
    expect(screen.getByRole("combobox")).toHaveFocus();
    expect(screen.getAllByRole("link")).toHaveLength(44);
  });

  it("focuses search with / and Ctrl+K, but / stays a character inside a field", async () => {
    const { user } = renderUi(home());
    const input = screen.getByRole("combobox");
    await user.keyboard("/");
    expect(input).toHaveFocus();
    expect(input).toHaveValue("");
    await user.keyboard("/");
    expect(input).toHaveValue("/");
    input.blur();
    await user.keyboard("{Control>}k{/Control}");
    expect(input).toHaveFocus();
  });
});

describe("AppHeader", () => {
  const header = (
    <>
      <AppHeader
        tools={galleryTools("en")}
        menu={[{ id: "main", items: [{ id: "privacy", label: "Privacy" }] }]}
      />
      <main id="main" tabIndex={-1} />
    </>
  );

  it("shows the product name as the home link, the byline and the menu", async () => {
    const { user } = renderUi(header);
    expect(screen.getByRole("link", { name: "PDF Tools" })).toHaveAttribute("href", "#/");
    expect(screen.getByText("By KimHuu")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Menu" }));
    expect(await screen.findByRole("menuitem", { name: "Privacy" })).toBeInTheDocument();
  });

  it("skips to the main content without changing the route", async () => {
    const { user } = renderUi(header);
    await user.tab();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("main")).toHaveFocus();
    expect(location.hash).toBe("");
  });

  it("opens search with /, clears it with Escape first, then closes and returns focus", async () => {
    const { user } = renderUi(header);
    const menu = screen.getByRole("button", { name: "Menu" });
    menu.focus();
    await user.keyboard("/");
    const input = await screen.findByRole("combobox", { name: "Search tools" });
    expect(input).toHaveFocus();
    await user.keyboard("nen{Escape}");
    expect(input).toHaveValue("");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
    await waitFor(() => expect(menu).toHaveFocus());
  });
});
