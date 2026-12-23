import { beforeEach, describe, expect, it, vi } from "vitest";

import type { InputFile } from "./job";
import { createPrivacyPolicy, enforceLocalOnlyCsp, redeemUploadGrant, type UploadGrant } from "./policy";

const file = (name: string): InputFile => ({ id: name, name, blob: new Blob([name]) });
const tool = { vi: "Thử", en: "Test" };

beforeEach(() => localStorage.clear());

function setup(confirm = async () => true) {
  const enforce = vi.fn();
  const confirmUpload = vi.fn(confirm);
  return { enforce, confirmUpload, policy: createPrivacyPolicy({ confirmUpload, enforce }) };
}

describe("privacy policy", () => {
  it("issues a grant only after the user agrees", async () => {
    const files = [file("a.pdf")];
    const accepted = setup();
    const grant = await accepted.policy.requestUpload({ tool, files });
    expect(accepted.confirmUpload).toHaveBeenCalledWith({ tool, files });
    expect(() => redeemUploadGrant(grant, files)).not.toThrow();

    const declined = setup(async () => false);
    await expect(declined.policy.requestUpload({ tool, files })).rejects.toMatchObject({ code: "cancelled" });
  });

  it("accepts a grant once", async () => {
    const files = [file("a.pdf")];
    const grant = await setup().policy.requestUpload({ tool, files });
    redeemUploadGrant(grant, files);
    expect(() => redeemUploadGrant(grant, files)).toThrow(expect.objectContaining({ code: "local-only" }));
  });

  it("rejects a forged grant", () => {
    expect(() => redeemUploadGrant({} as UploadGrant, [])).toThrow(expect.objectContaining({ code: "local-only" }));
  });

  it("rejects files the user did not agree to send", async () => {
    const grant = await setup().policy.requestUpload({ tool, files: [file("a.pdf")] });
    expect(() => redeemUploadGrant(grant, [file("secret.pdf")])).toThrow();
  });

  it("refuses without asking in Local-only Mode", async () => {
    const { policy, confirmUpload } = setup();
    expect(policy.setLocalOnly(true)).toBe("applied");
    await expect(policy.requestUpload({ tool, files: [file("a.pdf")] })).rejects.toMatchObject({ code: "local-only" });
    expect(confirmUpload).not.toHaveBeenCalled();
  });

  it("refuses when Local-only Mode is turned on while the question is open", async () => {
    let answer!: (value: boolean) => void;
    const { policy } = setup(() => new Promise((resolve) => { answer = resolve; }));
    const request = policy.requestUpload({ tool, files: [file("a.pdf")] });
    policy.setLocalOnly(true);
    answer(true);
    await expect(request).rejects.toMatchObject({ code: "local-only" });
  });

  it("invalidates issued grants and aborts running uploads when turned on", async () => {
    const { policy } = setup();
    const files = [file("a.pdf")];
    const running = redeemUploadGrant(await policy.requestUpload({ tool, files }), files);
    const unused = await policy.requestUpload({ tool, files });
    policy.setLocalOnly(true);
    expect(running.aborted).toBe(true);
    expect(running.reason).toMatchObject({ code: "local-only" });
    expect(() => redeemUploadGrant(unused, files)).toThrow(expect.objectContaining({ code: "local-only" }));
  });

  it("remembers the choice and needs a reload to turn off", () => {
    const first = setup();
    first.policy.setLocalOnly(true);
    expect(first.enforce).toHaveBeenCalledOnce();
    expect(first.policy.setLocalOnly(false)).toBe("reload-required");
    expect(first.policy.localOnly).toBe(true);
    expect(setup().policy.localOnly).toBe(false);

    first.policy.setLocalOnly(true);
    const second = setup();
    expect(second.policy.localOnly).toBe(true);
    expect(second.enforce).toHaveBeenCalledOnce();
  });
});

describe("enforceLocalOnlyCsp", () => {
  it("adds one policy that only allows same-origin connections", () => {
    const page = document.implementation.createHTMLDocument();
    enforceLocalOnlyCsp(page);
    enforceLocalOnlyCsp(page);
    const tags = page.head.querySelectorAll('meta[http-equiv="Content-Security-Policy"]');
    expect([...tags].map((tag) => tag.getAttribute("content"))).toEqual(["connect-src 'self'"]);
  });
});
