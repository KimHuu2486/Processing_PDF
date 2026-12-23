import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tools } from "../platform/registry";
import { takeFiles, toolsFor, sendFilesTo } from "./openFiles";

const pdf = (name = "a.pdf") => new File(["x"], name, { type: "application/pdf" });
const png = new File(["x"], "a.png", { type: "image/png" });
const ids = (files: File[]) => toolsFor(tools, files).map((tool) => tool.id);

describe("toolsFor", () => {
  it("matches one file by type or extension", () => {
    expect(ids([pdf()])).toEqual(expect.arrayContaining(["merge", "split", "organize", "crop"]));
    expect(ids([pdf()])).not.toContain("images-to-pdf");
    expect(ids([new File(["x"], "A.PDF")])).toContain("split");
    expect(ids([png])).toEqual(["images-to-pdf", "scan-to-pdf"]);
  });

  it("offers several files only to tools that take several, and never drops one", () => {
    expect(ids([pdf(), pdf("b.pdf")])).toEqual(["merge"]);
    expect(ids([pdf(), png])).toEqual([]);
    expect(ids([])).toEqual([]);
  });
});

describe("handing files over", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    window.location.hash = "";
  });

  it("gives the files to the chosen tool once", () => {
    const file = pdf();
    sendFilesTo("split", [file]);
    expect(window.location.hash).toBe("#/split");
    expect(takeFiles("merge")).toBeNull();
    sendFilesTo("split", [file]);
    expect(takeFiles("split")).toEqual([file]);
    expect(takeFiles("split")).toBeNull();
  });
});
