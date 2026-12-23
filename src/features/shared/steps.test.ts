import { describe, expect, it, vi } from "vitest";

import { formatMessage, registerMessages } from "../../platform/i18n";
import { type Catalog, LOCALES } from "../../platform/messages";
import { allTools } from "../../platform/registry";
import { steps } from "./steps";

vi.mock("./pdfMetadata", () => ({
  readPdfMetadata: async () => ({ pageCount: 3, encrypted: false }),
  readFirstPageSize: async () => ({ width: 595, height: 842 }),
}));

const catalogs = import.meta.glob<Catalog>("../*/messages.*.ts", { eager: true, import: "default" });
for (const [path, catalog] of Object.entries(catalogs)) {
  registerMessages({ vi: {}, en: {}, [path.includes(".vi.") ? "vi" : "en"]: catalog });
}
const say = (locale: "vi" | "en") => (key: string, params?: Record<string, string | number>) =>
  formatMessage(locale, { key, params });
const file = new File(["x"], "Báo cáo.pdf", { type: "application/pdf" });

it("belongs to a tool that accepts several files", () => {
  expect(steps.size).toBeGreaterThan(20);
  for (const id of steps.keys()) expect(allTools.find((tool) => tool.id === id)?.multiple, id).toBe(true);
});

describe.each([...steps])("the step of %s", (_, step) => {
  const settings = step.initial(say("vi"), "vi");
  const context = { outputName: "a.pdf", isForAnyFile: true, locale: "vi" as const, secret: "mat-khau" };

  it("reads its own settings back and refuses everything else", () => {
    const saved = () => JSON.parse(JSON.stringify(settings)) as Record<string, unknown>;
    expect(step.isSettings(saved())).toBe(true);
    for (const value of [null, [], "x", 1, { ...saved(), extra: 1 }]) expect(step.isSettings(value)).toBe(false);
    for (const key of Object.keys(settings)) {
      const rest = saved();
      delete rest[key];
      expect(step.isSettings(rest), `without ${key}`).toBe(false);
      for (const value of [undefined, { a: 1 }, [], "\u0000", Infinity, -1e9]) {
        expect(step.isSettings({ ...saved(), [key]: value }), `${key}: ${String(value)}`).toBe(false);
      }
    }
  });

  it("makes input that its operation accepts, for any file", async () => {
    const source = { file, pageCount: 3 };
    if (step.combine) {
      const execution = step.execution(settings);
      const joined = step.tool === "images-to-pdf" ? undefined : await step.combine(settings, [source, source], context);
      if (joined && execution.kind !== "server") expect(() => execution.local.validate(joined)).not.toThrow();
      return;
    }
    const input = await step.toInput(settings, source, context);
    const execution = step.execution(settings, file);
    if (execution.kind !== "server") expect(() => execution.local.validate(input)).not.toThrow();
    expect(input).toMatchObject({ file: { name: "Báo cáo.pdf", blob: file } });
    expect(step.problem?.(settings, say("vi"))).toBeUndefined();
  });

  it("describes its settings in both languages", () => {
    for (const locale of LOCALES) {
      const summary = step.summary(settings, say(locale), locale);
      expect(summary).not.toMatch(/undefined|NaN|\[object|[a-z]+\.[a-z-]+\.[a-z]/);
    }
  });
});
