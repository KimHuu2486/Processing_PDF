import { describe, expect, it } from "vitest";

import { textInputs } from "../../../e2e/fixtures";
import { sanitizeSvg, svgSize } from "./svgImage";

const svg = (content: string, attributes = "") => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attributes}>${content}</svg>`;
const clean = (content: string) => {
  const result = sanitizeSvg(svg(content));
  return { markup: result.svg.outerHTML, removed: result.removedReferences };
};

describe("sanitizeSvg", () => {
  it("removes scripts, handlers and outside images, and keeps the drawing", () => {
    const { svg: result, removedReferences } = sanitizeSvg(textInputs().svg.toString());
    expect(result.outerHTML).not.toMatch(/script|__pwned|example\.invalid/);
    expect(result.querySelector("text")).not.toBeNull();
    expect(removedReferences).toBe(true);
    expect(clean('<rect width="5" height="5" onload="x()"/><foreignObject><b>x</b></foreignObject>').markup).not.toMatch(/onload|foreignObject/i);
  });

  it.each([
    '<use href="https://example.invalid/a.svg#b"/>',
    '<use xlink:href="//example.invalid/a.svg#b"/>',
    '<image href="data:image/svg+xml,example.invalid"/>',
    '<rect fill="url(https://example.invalid/#a)"/>',
    '<rect style="fill: url( &quot;https://example.invalid/#a&quot;)"/>',
    '<rect style="fill: u\\72l(https://example.invalid/#a)"/>',
    '<style>@import "https://example.invalid/a.css";</style>',
    '<style>@font-face { font-family: a; src: url(https://example.invalid/a.woff) }</style>',
  ])("removes the outside reference in %s", (content) => {
    const { markup, removed } = clean(content);
    expect(markup).not.toContain("example.invalid");
    expect(removed).toBe(true);
  });

  it("keeps references inside the file, embedded images and styles", () => {
    const { markup, removed } = clean(
      '<defs><linearGradient id="g"/><path id="p" d="M0 0h1"/></defs><style>.a { fill: url(#g) }</style>' +
      '<rect class="a" fill="url(#g)"/><use href="#p"/><image href="data:image/png;base64,AAAA"/>',
    );
    expect(markup).toContain('fill="url(#g)"');
    expect(markup).toContain(".a { fill: url(#g) }");
    expect(markup).toContain('href="#p"');
    expect(markup).toContain("data:image/png;base64,AAAA");
    expect(removed).toBe(false);
  });

  it("refuses a file without a drawing", () => {
    expect(() => sanitizeSvg("<p>hello</p>")).toThrow();
  });
});

describe("svgSize", () => {
  it.each([
    ['width="200" height="100"', 200, 100],
    ['width="1in" height="2.54cm"', 96, 96],
    ['viewBox="0 0 40 20"', 40, 20],
    ['width="100%" height="100%" viewBox="0,0,40,20"', 40, 20],
    ['width="80" viewBox="0 0 40 20"', 80, 40],
    ["", 300, 150],
  ])("reads %s", (attributes, width, height) => {
    const size = svgSize(sanitizeSvg(svg("", attributes)).svg);
    expect(size.width).toBeCloseTo(width);
    expect(size.height).toBeCloseTo(height);
  });
});
