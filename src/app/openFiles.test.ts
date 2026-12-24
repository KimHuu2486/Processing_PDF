import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tools } from "../platform/registry";
import { takeFiles, toolsFor, sendFilesTo } from "./openFiles";

const pdf = (name = "a.pdf") => new File(["x"], name, { type: "application/pdf" });
const png = new File(["x"], "a.png", { type: "image/png" });
/** A fixed set, so that a new tool does not change what these tests expect. */
const known = tools.filter(({ id }) => ["merge", "split", "crop", "images-to-pdf"].includes(id));
const ids = (files: File[]) => toolsFor(known, files).map((tool) => tool.id);

describe("toolsFor", () => {
  it("matches one file by type or extension", () => {
    expect(ids([pdf()])).toEqual(["merge", "split", "crop"]);
    expect(ids([new File(["x"], "A.PDF")])).toContain("split");
    expect(ids([png])).toEqual(["images-to-pdf"]);
  });

  it("offers several files only to tools that take several, and never drops one", () => {
    expect(ids([pdf(), pdf("b.pdf")])).toEqual(["merge", "split"]);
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
