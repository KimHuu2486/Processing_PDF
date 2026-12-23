import { describe, expect, it } from "vitest";

import { textInputs } from "../../../e2e/fixtures";
import { decodeHtml, printableHtml } from "./htmlDocument";

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));

describe("printableHtml", () => {
  it("keeps the content and removes scripts and everything that is loaded from elsewhere", () => {
    const { html, isPartial, hadScripts } = printableHtml(textInputs().html.toString());
    expect(html).toMatch(/<h1>[^<]+<\/h1>/);
    expect(html).not.toMatch(/example\.invalid|<script|onerror|__pwned|<link/);
    expect({ isPartial, hadScripts }).toEqual({ isPartial: true, hadScripts: true });
  });

  it("puts a policy that forbids scripts and requests before everything else", () => {
    const { html } = printableHtml("<!doctype html><title>T</title><style>p{}</style><p>x</p>");
    expect(html).toMatch(/^<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'/i);
    expect(html).toContain("<title>T</title>");
  });

  it.each([
    '<img src="https://example.invalid/a.png">',
    '<img src="data:image/png;base64,AA" srcset="//example.invalid/a.png 2x">',
    '<table background="https://example.invalid/a.png"><tr><td>x</td></tr></table>',
    '<video poster="https://example.invalid/a.png" src="https://example.invalid/a.mp4"></video>',
    '<iframe src="https://example.invalid/"></iframe>',
    '<object data="https://example.invalid/"></object>',
    '<svg><image href="https://example.invalid/a.png"/></svg>',
    '<svg><use xlink:href="https://example.invalid/a.svg#a"/></svg>',
    '<p style="background: url(https://example.invalid/a.png)">x</p>',
    "<style>@import url('https://example.invalid/a.css');</style>",
    '<style>@import "https://example.invalid/a.css" screen;</style>',
    "<style>@font-face { font-family: a; src: url( 'https://example.invalid/a.woff' ) }</style>",
  ])("removes what %s would load", (content) => {
    const { html, isPartial } = printableHtml(`<p>text</p>${content}`);
    expect(html).not.toContain("example.invalid");
    expect(isPartial).toBe(true);
  });

  it("follows no refresh and no base address", () => {
    const { html } = printableHtml(
      '<meta http-equiv="refresh" content="0;url=https://example.invalid/"><base href="https://example.invalid/"><p>x</p>',
    );
    expect(html).not.toContain("example.invalid");
  });

  it("keeps styles, embedded images and links", () => {
    const { html, isPartial, hadScripts } = printableHtml(
      '<style>.a { color: red; background: url(data:image/png;base64,AA) }</style><p class="a" style="margin: 1px">' +
        '<img src="data:image/png;base64,AA"><a href="https://example.com/">link</a></p>',
    );
    expect(html).toContain("color: red");
    expect(html).toContain("url(data:image/png;base64,AA)");
    expect(html).toContain('style="margin: 1px"');
    expect(html).toContain('href="https://example.com/"');
    expect({ isPartial, hadScripts }).toEqual({ isPartial: false, hadScripts: false });
  });

  it("tells when nothing is left to print", () => {
    expect(printableHtml('<div id="app"></div><script src="a.js"></script>').isEmpty).toBe(true);
    expect(printableHtml("<title>Only a title</title>").isEmpty).toBe(true);
    expect(printableHtml('<img src="data:image/png;base64,AA">').isEmpty).toBe(false);
  });
});

describe("decodeHtml", () => {
  it("reads UTF-8, UTF-16 and the encoding that the page names", () => {
    expect(decodeHtml(new TextEncoder().encode("Tiếng Việt"))).toBe("Tiếng Việt");
    expect(decodeHtml(bytes(0xff, 0xfe, 0x3c, 0x00, 0xa1, 0x1e))).toBe("<ạ");
    expect(decodeHtml(bytes(...ascii('<meta charset="windows-1252">'), 0xe9))).toMatch(/é$/);
    expect(
      decodeHtml(bytes(...ascii('<meta http-equiv="Content-Type" content="text/html; charset=koi8-r">'), 0xc1)),
    ).toMatch(/а$/);
  });

  it("does not fail on an unknown encoding", () => {
    expect(decodeHtml(bytes(...ascii('<meta charset="nonsense">ok'), 0xe9))).toContain("ok");
  });

  it("sends links to a new window, which the sandbox refuses, and keeps their address", () => {
    const { html } = printableHtml('<p>x <a href="https://example.invalid/" target="_top">a</a></p><svg><a href="#b"><text>b</text></a></svg>');
    const links = [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("target"))).toEqual(["_blank", "_blank"]);
    expect(links[0].getAttribute("href")).toBe("https://example.invalid/");
  });
});
