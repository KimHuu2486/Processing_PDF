import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { formatMessage, initLocale, registerMessages, setLocale, useI18n } from "./i18n";

const catalogs = {
  vi: {
    "demo.hello": "Xin chào {name}",
    "demo.pages": "{count} trang",
    "demo.only-vi": "Chỉ có tiếng Việt",
  },
  en: {
    "demo.hello": "Hello {name}",
    "demo.pages": "{count, plural, one {# page} other {# pages}}",
  },
};

beforeEach(() => {
  registerMessages(catalogs);
});
afterEach(() => {
  localStorage.clear();
  act(() => setLocale("vi"));
});

describe("formatMessage", () => {
  it("fills parameters in the requested language", () => {
    expect(formatMessage("vi", { key: "demo.hello", params: { name: "An" } })).toBe("Xin chào An");
    expect(formatMessage("en", { key: "demo.hello", params: { name: "An" } })).toBe("Hello An");
  });

  it("chooses English plural forms", () => {
    expect(formatMessage("en", { key: "demo.pages", params: { count: 1 } })).toBe("1 page");
    expect(formatMessage("en", { key: "demo.pages", params: { count: 3 } })).toBe("3 pages");
  });

  it("does not expand placeholders that arrive inside a parameter", () => {
    expect(
      formatMessage("en", { key: "demo.hello", params: { name: "{name}$&.pdf" } }),
    ).toBe("Hello {name}$&.pdf");
  });

  it("falls back to Vietnamese and then to the key", () => {
    expect(formatMessage("en", { key: "demo.only-vi" })).toBe("Chỉ có tiếng Việt");
    expect(formatMessage("en", { key: "demo.missing" })).toBe("demo.missing");
  });
});

describe("locale store", () => {
  function Greeting() {
    const { text } = useI18n();
    return <p>{text({ key: "demo.hello", params: { name: "An" } })}</p>;
  }

  it("re-renders text already on screen and updates html lang", () => {
    render(<Greeting />);
    expect(screen.getByText("Xin chào An")).toBeInTheDocument();
    act(() => setLocale("en"));
    expect(screen.getByText("Hello An")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("restores the stored preference and ignores unknown values", () => {
    act(() => setLocale("en"));
    document.documentElement.lang = "vi";
    act(() => initLocale());
    expect(document.documentElement.lang).toBe("en");
    localStorage.setItem("pdf-tools.locale", "fr");
    act(() => initLocale());
    expect(document.documentElement.lang).toBe("vi");
  });
});
