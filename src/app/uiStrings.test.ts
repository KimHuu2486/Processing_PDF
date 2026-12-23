import { describe, expect, it } from "vitest";

import { formatMessage } from "../platform/i18n";
import { LOCALES, type Locale, type Message } from "../platform/messages";
import { uiStrings } from "./uiStrings";

const stringsIn = (locale: Locale) =>
  uiStrings({ locale, t: (key: string, params?: Message["params"]) => formatMessage(locale, { key, params }) });

/** Every text, with sample values in the texts that take some. */
function texts(value: unknown, count: number): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return [value(count, count, count) as string];
  return Object.values(value as object).flatMap((entry) => texts(entry, count));
}

describe("uiStrings", () => {
  it.each(LOCALES)("fills every text of the shared components in %s", (locale) => {
    const strings = stringsIn(locale);
    for (const count of [1, 3]) {
      for (const text of texts(strings, count)) {
        expect(text).not.toMatch(/^core\.|[{}#]/);
        expect(text.trim()).not.toBe("");
      }
    }
    expect(strings.byline).toBe("By KimHuu");
  });

  it("uses the singular and the plural in English", () => {
    const strings = stringsIn("en");
    expect(strings.rangeCount(1)).toBe("1 page");
    expect(strings.rangeCount(3)).toBe("3 pages");
    expect(strings.pages.moved(2, 5)).toBe("2 pages moved to position 5");
  });
});
