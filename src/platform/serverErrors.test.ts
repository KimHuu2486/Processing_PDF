// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import coreEn from "./messages/core.en";
import coreVi from "./messages/core.vi";
import { isServerProblem, SERVER_PROBLEMS, serverError } from "./serverErrors";

describe("problems with the server", () => {
  it("cover every error code of the backend", () => {
    const source = readFileSync("backend/app/errors.py", "utf8");
    const list = /ErrorCode = Literal\[([^\]]+)\]/.exec(source)![1];
    const codes = [...list.matchAll(/"([a-z-]+)"/g)].map((match) => match[1]);
    expect(codes.length).toBeGreaterThan(25);
    expect(codes.filter((code) => !isServerProblem(code))).toEqual([]);
  });

  it.each(SERVER_PROBLEMS)("%s has a text in both languages", (problem) => {
    const { key } = serverError(problem).info.message;
    expect(coreVi).toHaveProperty([key]);
    expect(coreEn).toHaveProperty([key]);
  });

  it("names the numbers that the server gives", () => {
    const message = (...args: Parameters<typeof serverError>) => serverError(...args).info.message;
    expect(message("too-many-pages", { details: { pages: 120, maxPages: 100 } }).params).toEqual({ pages: 120, max: 100 });
    expect(message("file-too-large", { details: { maxBytes: 20 * 1024 * 1024 } }).params).toEqual({ max: 20 });
    expect(message("too-many-pages", { details: { pages: "x" } }).params).toBeUndefined();
  });

  it("says when the daily limit ends", () => {
    const message = (...args: Parameters<typeof serverError>) => serverError(...args).info.message;
    expect(message("daily-limit", { retryAfter: 7300 })).toEqual({ key: "core.server.daily-limit-for", params: { hours: 3 } });
    // A job that ends with it has no Retry-After.
    expect(message("daily-limit", { details: { retryAfter: 60 } })).toEqual({ key: "core.server.daily-limit-for", params: { hours: 1 } });
    expect(coreVi).toHaveProperty(["core.server.daily-limit-for"]);
    expect(coreEn).toHaveProperty(["core.server.daily-limit-for"]);
  });

  it("does not take inherited names for codes", () => {
    expect(isServerProblem("toString")).toBe(false);
  });
});
