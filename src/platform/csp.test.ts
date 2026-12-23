// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { allowApiOrigin, parseApiOrigin } from "./csp";

const html = readFileSync("index.html", "utf8");

describe("backend origin in the page policy", () => {
  it("leaves the page unchanged when no backend is configured", () => {
    expect(parseApiOrigin(undefined)).toBeUndefined();
    expect(parseApiOrigin(" ")).toBeUndefined();
    expect(allowApiOrigin(html, undefined)).toBe(html);
  });

  it("adds exactly the configured origin to connect-src", () => {
    const origin = parseApiOrigin("https://api.example.test/");
    expect(allowApiOrigin(html, origin)).toContain("connect-src 'self' https://api.example.test;");
  });

  it.each(["http://api.example.test", "https://api.example.test/v1", "*", "https://a.test; script-src *"])(
    "rejects %s",
    (value) => expect(() => parseApiOrigin(value)).toThrow(),
  );

  it("allows a local backend during development", () => {
    expect(parseApiOrigin("http://localhost:8000")).toBe("http://localhost:8000");
  });
});
