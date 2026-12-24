import { describe, expect, it } from "vitest";

import { passwordForms, preparePassword } from "./passwordText";

describe("preparing a new password", () => {
  it.each([
    ["plain", "plain", false],
    ["two words", "two words", false],
    ["Mật khẩu số 1", "Mật khẩu số 1", true],
    ["Mật khẩu số 1".normalize("NFD"), "Mật khẩu số 1", true],
    ["a\u00a0b", "a b", true],
    ["I\u00adX", "IX", true],
    ["\u2168", "IX", true],
    ["\u00aa", "a", true],
    ["סיסמה", "סיסמה", true],
  ])("turns %j into %j", (typed, text, risky) => {
    expect(preparePassword(typed)).toEqual({ text, risky });
  });

  it.each([
    ["", "characters"],
    ["\u200b", "characters"],
    ["tab\there", "characters"],
    ["\u0007", "characters"],
    ["\ue000", "characters"],
    ["\ud800", "characters"],
    ["khóa 🔑", "characters"],
    ["\u202eabc", "characters"],
    ["סיסמה abc", "direction"],
    ["\u06271", "direction"],
    ["a".repeat(128), "too-long"],
    ["ệ".repeat(43), "too-long"],
  ])("refuses %j", (typed, problem) => {
    expect(preparePassword(typed)).toEqual({ problem });
  });

  it("accepts exactly 127 bytes", () => {
    expect(preparePassword("a".repeat(127))).toMatchObject({ risky: false });
  });
});

describe("byte forms of a typed password", () => {
  const hex = (password: string, revision: number) => passwordForms(password, revision).map((form) => Buffer.from(form).toString("hex"));

  it("has one form for ASCII, in every revision", () => {
    for (const revision of [2, 3, 4, 5, 6]) expect(hex("abc", revision)).toEqual(["616263"]);
    expect(hex("", 6)).toEqual([""]);
  });

  it("tries the single-byte encoding before UTF-8 in old files", () => {
    expect(hex("é€", 4)).toEqual(["e9a0", "c3a9e282ac"]);
    expect(hex("ệ", 3)).toEqual(["e1bb87"]);
  });

  it("covers composed and typed forms in new files", () => {
    expect(hex("ệ".normalize("NFD"), 6)).toEqual(["e1bb87", "65cca3cc82"]);
  });
});
