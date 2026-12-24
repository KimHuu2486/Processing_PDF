import { describe, expect, it } from "vitest";

import {
  editsOf, endsOf, hasEdits, isLinkComplete, lineBox, type LinkObject, linkObject, layText, mailUrl, straighten, turn, webUrl,
} from "./objects";
import type { ReportedLink } from "./operation";

const page = { width: 200, height: 300 };
const measure = (line: string, size: number) => line.length * size * 0.5;

describe("lines", () => {
  it("keeps the ends of a line in every direction", () => {
    const [a, b, c, d] = [{ x: 20, y: 30 }, { x: 120, y: 90 }, { x: 120, y: 30 }, { x: 20, y: 90 }];
    for (const [from, to] of [[a, b], [b, a], [c, d], [d, c], [a, c], [c, a], [a, d], [d, a]] as const) {
      expect(endsOf(lineBox(from, to, page))).toEqual([from, to]);
    }
    const { box } = lineBox(a, c, page);
    expect(box).toEqual({ x: 14, y: 24, width: 112, height: 12 });
  });

  it("stays on the page, swaps ends and mirrors", () => {
    expect(endsOf(lineBox({ x: -50, y: 10 }, { x: 900, y: 10 }, page))).toEqual([{ x: 6, y: 10 }, { x: 194, y: 10 }]);
    expect(turn("north-west", false)).toBe("south-east");
    expect(turn("north-west", true)).toBe("south-west");
    expect(straighten({ x: 0, y: 0 }, { x: 100, y: 3 })).toEqual({ x: 100, y: 0 });
    expect(straighten({ x: 0, y: 0 }, { x: 100, y: 30 })).toEqual({ x: 100, y: 30 });
  });
});

describe("layText", () => {
  const text = { text: "một hai ba", size: 10, box: { x: 10, y: 10, width: 1, height: 1 }, hasFixedWidth: false };

  it("makes the box as wide as its text, up to the edge of the page", () => {
    expect(layText(text, page, measure, "Chữ mới")).toMatchObject({ lines: ["một hai ba"], box: { width: 50, height: 13.5 } });
    const near = layText({ ...text, box: { ...text.box, x: 165 } }, page, measure, "Chữ mới");
    expect(near.lines).toEqual(["một hai", "ba"]);
    expect(near.box.x + near.box.width).toBeLessThanOrEqual(200);
    expect(near.box.height).toBeCloseTo(27);
  });

  it("breaks lines at a width that was chosen, and is as wide as the hint while empty", () => {
    expect(layText({ ...text, hasFixedWidth: true, box: { ...text.box, width: 36 } }, page, measure, "").lines).toEqual(["một hai", "ba"]);
    expect(layText({ ...text, text: "" }, page, measure, "Chữ mới").box.width).toBe(35);
  });
});

describe("addresses", () => {
  it("completes what people type and refuses what a browser would not open", () => {
    expect(webUrl(" vidu.vn/a?b=1 ")).toBe("https://vidu.vn/a?b=1");
    expect(webUrl("vidu.vn:8080")).toBe("https://vidu.vn:8080");
    expect(webUrl("http://intranet/x")).toBe("http://intranet/x");
    for (const wrong of ["", "vidu", "javascript:alert(1)", "file:///etc", "a b.vn", "ftp://a.vn", "a@vidu.vn", "https://"]) expect(webUrl(wrong), wrong).toBeNull();
    expect(mailUrl(" ten@vidu.vn ")).toBe("mailto:ten@vidu.vn");
    expect(mailUrl("ten@vidu")).toBeNull();
  });
});

describe("links of the file", () => {
  const link = (id: string, target: ReportedLink["target"]): ReportedLink => ({ id, pageIndex: 0, x: 1, y: 2, width: 30, height: 4, target });
  const existing = [
    link("0:0", { kind: "url", url: "https://a.vn" }), link("0:1", { kind: "url", url: "mailto:a@b.vn" }),
    link("0:2", { kind: "page", pageIndex: 3 }), link("0:3", null),
  ];
  const objects = existing.map(linkObject);

  it("are not touched unless they change", () => {
    expect(objects.map(({ opens, address, page }) => [opens, address, page])).toEqual([
      ["web", "https://a.vn", 1], ["mail", "a@b.vn", 1], ["page", "", 4], [null, "", 1],
    ]);
    expect(hasEdits(editsOf(objects, existing))).toBe(false);
    expect(objects.every(isLinkComplete)).toBe(true);
  });

  it("report only what changed", () => {
    const [web, , toPage, other] = objects;
    const moved: LinkObject = { ...other, box: { ...other.box, x: 9 } };
    const { links } = editsOf([{ ...web, address: "b.vn" }, { ...toPage, page: 2 }, moved], existing);
    expect(links).toEqual({
      added: [],
      changed: [
        { id: "0:0", target: { kind: "url", url: "https://b.vn" } }, { id: "0:2", target: { kind: "page", pageIndex: 1 } },
        { id: "0:3", box: { x: 9, y: 2, width: 30, height: 4 } },
      ],
      removed: ["0:1"],
    });
    expect(isLinkComplete(moved)).toBe(true);
    expect(isLinkComplete({ ...web, address: "" })).toBe(false);
    expect(isLinkComplete({ ...other, opens: "web" })).toBe(false);
  });
});
