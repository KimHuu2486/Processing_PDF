import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deleteSaved, saveSignature, useSavedSignatures } from "./savedSignatures";

const KEY = "pdf-tools.signatures";
const ink = (text = "png") => ({ blob: new Blob([text], { type: "image/png" }), width: 300, height: 100 });
const saved = () => renderHook(() => useSavedSignatures()).result;

describe("saved signatures", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("keeps a signature until it is deleted, and leaves nothing behind", async () => {
    const result = saved();
    expect(result.current).toEqual([]);
    await act(async () => expect(await saveSignature(ink("drawing"))).toBe(true));
    const [first] = result.current;
    expect(first).toMatchObject({ width: 300, height: 100 });
    expect(await first.blob.text()).toBe("drawing");
    act(() => deleteSaved(first.id));
    expect(result.current).toEqual([]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("keeps the newest five", async () => {
    const result = saved();
    await act(async () => {
      for (let index = 0; index < 7; index += 1) await saveSignature(ink(`n${index}`));
    });
    expect(await Promise.all(result.current.map(({ blob }) => blob.text()))).toEqual(["n6", "n5", "n4", "n3", "n2"]);
  });

  it("says so when the browser refuses to store", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const result = saved();
    await act(async () => expect(await saveSignature(ink())).toBe(false));
    expect(result.current).toEqual([]);
  });

  it("ignores damaged and foreign entries", () => {
    localStorage.setItem(KEY, JSON.stringify([{ id: "a", url: "https://example.com/x.png", width: 1, height: 1 }, 3, { id: "b" }]));
    expect(saved().current).toEqual([]);
    localStorage.setItem(KEY, "{");
    expect(saved().current).toEqual([]);
  });
});
