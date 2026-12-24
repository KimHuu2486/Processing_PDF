import { readFileSync } from "node:fs";

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import bootstrap from "./theme-bootstrap.js?raw";
import { THEME_COLORS, THEME_STORAGE_KEY, applyThemeChoice, readThemeChoice } from "./theme";
import { useTheme } from "./useTheme";

const tokens = readFileSync("src/ui/tokens.css", "utf8");

let systemDark = false;
let notify: (() => void) | undefined;

beforeEach(() => {
  systemDark = false;
  notify = undefined;
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" content="#000000">';
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return systemDark;
    },
    addEventListener: (_type: string, listener: () => void) => (notify = listener),
    removeEventListener: () => (notify = undefined),
  }));
});
afterEach(() => vi.unstubAllGlobals());

const runBootstrap = () => new Function(bootstrap)();
const theme = () => document.documentElement.dataset.theme;
const themeColor = () => document.querySelector("meta")!.content;

describe("theme bootstrap script", () => {
  it.each([
    [null, false, "light"],
    [null, true, "dark"],
    ["dark", false, "dark"],
    ["light", true, "light"],
    ["nonsense", true, "dark"],
  ])("with stored %s and system dark %s starts %s", (stored, dark, expected) => {
    if (stored) localStorage.setItem(THEME_STORAGE_KEY, stored);
    systemDark = dark;
    runBootstrap();
    expect(theme()).toBe(expected);
    expect(themeColor()).toBe(THEME_COLORS[expected as "light" | "dark"]);
  });

  it("falls back to the system theme when storage is blocked", () => {
    systemDark = true;
    vi.stubGlobal("localStorage", {
      getItem() {
        throw new Error("blocked");
      },
    });
    runBootstrap();
    expect(theme()).toBe("dark");
  });
});

describe("theme choice", () => {
  it("uses the surface token as the browser bar colour", () => {
    const surfaces = [...tokens.matchAll(/--surface: (#\w+);/g)].map((match) => match[1]);
    expect(surfaces).toEqual([THEME_COLORS.light, THEME_COLORS.dark]);
  });

  it("stores an explicit choice and forgets it when following the system", () => {
    applyThemeChoice("dark");
    expect([theme(), readThemeChoice()]).toEqual(["dark", "dark"]);
    applyThemeChoice("system");
    expect([theme(), readThemeChoice()]).toEqual(["light", "system"]);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("follows a system change only while the choice is system", () => {
    const { result } = renderHook(() => useTheme());
    systemDark = true;
    act(() => notify?.());
    expect(theme()).toBe("dark");
    act(() => result.current[1]("light"));
    act(() => notify?.());
    expect(theme()).toBe("light");
    expect(result.current[0]).toBe("light");
  });
});
