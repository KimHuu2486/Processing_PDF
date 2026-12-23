// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { Catalog } from "./messages";
import coreEn from "./messages/core.en";
import coreVi from "./messages/core.vi";
import { loadOperation, operationLoaders } from "./operations";
import { allTools as tools, offeredTools, type RegisteredTool } from "./registry";

const catalogs = import.meta.glob<Catalog>("../features/*/messages.*.ts", { eager: true, import: "default" });
const operationFiles = Object.keys(import.meta.glob("../features/*/*.op.ts"));
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)[},]/g)].map((match) => match[1]))].sort();

function expectParity(vi: Catalog, en: Catalog) {
  expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  for (const key of Object.keys(vi)) {
    expect(vi[key].trim(), key).not.toBe("");
    expect(en[key].trim(), key).not.toBe("");
    expect(placeholders(en[key]), key).toEqual(placeholders(vi[key]));
  }
}

describe("tool registry", () => {
  it("has unique tools and capability owners", () => {
    const ids = tools.map((tool) => tool.id);
    const capabilities = tools.flatMap((tool) => tool.capabilities);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(capabilities).size).toBe(capabilities.length);
  });

  it.each(tools.map((tool) => [tool.id, tool] as const))("%s lives in its own folder and is complete", (id, tool) => {
    const source = readFileSync(`src/features/${id}/tool.ts`, "utf8");
    expect(source).not.toMatch(/from "(pdf-lib|@cantoo|pdfjs-dist|.*\/pdf\/)/);
    for (const locale of ["vi", "en"] as const) {
      expect(tool.title[locale]).not.toBe("");
      expect(tool.description[locale]).not.toBe("");
    }
    const vi = catalogs[`../features/${id}/messages.vi.ts`];
    const en = catalogs[`../features/${id}/messages.en.ts`];
    expect(Object.keys(vi).filter((key) => !key.startsWith(`${id}.`))).toEqual([]);
    expectParity(vi, en);
  });

  it("translates every shared message", () => {
    expect(Object.keys(coreVi).filter((key) => !key.startsWith("core."))).toEqual([]);
    expectParity(coreVi, coreEn);
  });
});

describe("tools of a build", () => {
  const tool = (id: string, execution: string) => ({ id, execution }) as RegisteredTool;
  const all = [tool("a", "local"), tool("b", "server"), tool("c", "hybrid")];

  it("are all there with a server", () => {
    expect(offeredTools(all, true)).toEqual(all);
  });

  it("only run in the browser without one", () => {
    expect(offeredTools(all, false)).toEqual([tool("a", "local"), tool("c", "local")]);
  });
});

describe("operations", () => {
  it("have unique file names that match their ids", async () => {
    expect(operationFiles.length).toBeGreaterThan(0);
    expect(operationLoaders.size).toBe(operationFiles.length);
    for (const id of operationLoaders.keys()) {
      expect((await loadOperation(id)).ref.id).toBe(id);
    }
  });
});
