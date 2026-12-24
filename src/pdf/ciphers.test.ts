// @vitest-environment node
import { createCipheriv, createHash, randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { aesCbcDecrypt, md5, rc4 } from "./ciphers";

const bytes = (length: number) => new Uint8Array(randomBytes(length));
const hex = (data: Uint8Array) => Buffer.from(data).toString("hex");

describe("ciphers of older files", () => {
  it.each([0, 1, 55, 56, 63, 64, 65, 119, 1000])("hashes %i bytes with MD5 like node", (length) => {
    const data = bytes(length);
    expect(hex(md5(data.subarray(0, 3), data.subarray(3)))).toBe(createHash("md5").update(data).digest("hex"));
  });

  it("matches the published RC4 vectors", () => {
    const text = (value: string) => new TextEncoder().encode(value);
    expect(hex(rc4(text("Key"), text("Plaintext")))).toBe("bbf316e8d940af0ad3");
    expect(hex(rc4(text("Wiki"), text("pedia")))).toBe("1021bf0420");
  });

  it.each([16, 32])("decrypts AES-CBC with a key of %i bytes like node", (size) => {
    for (const length of [0, 16, 48, 4096]) {
      const [key, iv, data] = [bytes(size), bytes(16), bytes(length)];
      const cipher = createCipheriv(`aes-${size * 8}-cbc`, key, iv).setAutoPadding(false);
      const encrypted = new Uint8Array(Buffer.concat([cipher.update(data), cipher.final()]));
      expect(hex(aesCbcDecrypt(key, iv, encrypted))).toBe(hex(data));
    }
  });
});
