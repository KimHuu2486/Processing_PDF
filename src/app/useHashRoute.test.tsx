import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { answerLeaving, goToRoute, holdRoute, parseRoute, useHashRoute, useLeaving } from "./useHashRoute";

const goTo = (hash: string) =>
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });

beforeEach(() => goTo("#/crop"));
afterEach(() => goTo("#/"));

describe("parseRoute", () => {
  it.each([
    ["", "/"],
    ["#/", "/"],
    ["#/merge", "/merge"],
    ["#/merge/?mode=alternate", "/merge"],
    ["#main", null],
  ])("%s is %s", (hash, route) => expect(parseRoute(hash)).toBe(route));
});

describe("unsaved work", () => {
  const setup = () => renderHook(() => ({ route: useHashRoute(), leaving: useLeaving() }));

  it("holds the route until the user decides to leave", () => {
    const { result } = setup();
    const release = holdRoute();
    goTo("#/merge");
    expect(result.current).toEqual({ route: "/crop", leaving: true });
    act(() => answerLeaving(true));
    expect(result.current).toEqual({ route: "/merge", leaving: false });
    release();
  });

  it("stays, with the old address, when the user stays", () => {
    const { result } = setup();
    const release = holdRoute();
    goTo("#/merge");
    act(() => answerLeaving(false));
    expect(result.current).toEqual({ route: "/crop", leaving: false });
    expect(window.location.hash).toBe("#/crop");
    release();
    goTo("#/split");
    expect(result.current.route).toBe("/split");
  });

  it("does not ask when the app itself carries the work to another tool", () => {
    const { result } = setup();
    const release = holdRoute();
    act(() => goToRoute("/split"));
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(result.current).toEqual({ route: "/split", leaving: false });
    release();
  });

  it("forgets the question when the user goes back to the held route", () => {
    const { result } = setup();
    const release = holdRoute();
    goTo("#/merge");
    goTo("#/crop");
    expect(result.current).toEqual({ route: "/crop", leaving: false });
    release();
  });
});
