/**
 * Checks a known password against a protected file and derives its key
 * (ISO 32000-2, 7.6.4). Nothing here searches for passwords.
 */
import { PDFArray, PDFBool, type PDFContext, PDFDict, PDFHexString, PDFName, PDFNumber, PDFString } from "@cantoo/pdf-lib";

import { aesCbcDecrypt, md5, rc4 } from "./ciphers";
import { resolve } from "./pageResources";
import { passwordForms } from "./passwordText";
import type { Permissions, ProtectionAlgorithm } from "./permissions";

type CipherName = "none" | "rc4" | "aes-128" | "aes-256";

export interface EncryptionDetails {
  readonly revision: number;
  readonly algorithm: ProtectionAlgorithm;
  readonly permissions: Permissions;
  readonly flags: number;
  readonly keyLengths: readonly number[];
  readonly streams: CipherName;
  readonly strings: CipherName;
  readonly encryptMetadata: boolean;
  readonly owner: Uint8Array;
  readonly user: Uint8Array;
  readonly ownerKey: Uint8Array;
  readonly userKey: Uint8Array;
  readonly fileId: Uint8Array;
}

export interface Access {
  /** The key of the file. Never store or report it. */
  readonly key: Uint8Array;
  /** Only the owner may change passwords and limits. */
  readonly level: "owner" | "user";
}

/** Protection by certificates, or by a method of another company. */
export class UnsupportedProtectionError extends Error {}

const name = (value: string) => PDFName.of(value);
const EMPTY = new Uint8Array();
const PADDING = Uint8Array.from(
  "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a".match(/../g) ?? [],
  (pair) => parseInt(pair, 16),
);

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, index) => value === b[index]);

function join(...parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

// --- Reading the encryption dictionary ----------------------------------------

export function readPermissions(flags: number, revision: number): Permissions {
  const bit = (position: number) => (flags & (1 << (position - 1))) !== 0;
  const detailed = revision >= 3;
  return {
    printing: !bit(3) ? "none" : !detailed || bit(12) ? "high" : "low",
    copying: bit(5),
    modifying: bit(4),
    annotating: bit(6),
    // Before revision 3 these were part of the wider permissions.
    fillingForms: detailed ? bit(9) || bit(6) : bit(6),
    assembling: detailed ? bit(11) || bit(4) : bit(4),
  };
}

export function readEncryption(context: PDFContext): EncryptionDetails | undefined {
  const dict = resolve(context, context.trailerInfo.Encrypt);
  if (!(dict instanceof PDFDict)) return undefined;
  const get = (key: string, from: PDFDict = dict) => resolve(context, from.get(name(key)));
  const number = (key: string) => {
    const value = get(key);
    return value instanceof PDFNumber ? value.asNumber() : undefined;
  };
  const bytes = (key: string) => {
    const value = get(key);
    return value instanceof PDFString || value instanceof PDFHexString ? value.asBytes() : EMPTY;
  };
  const [version, revision = 0] = [number("V"), number("R")];
  if (get("Filter") !== name("Standard")) throw new UnsupportedProtectionError("Not the standard security handler");
  const isKnown =
    ((version === 1 || version === 2) && (revision === 2 || revision === 3)) ||
    (version === 4 && revision === 4) || (version === 5 && (revision === 5 || revision === 6));
  if (!isKnown) throw new UnsupportedProtectionError(`Encryption V ${version}, R ${revision}`);

  const stated = number("Length") ?? 0;
  const statedLength = stated >= 40 && stated <= 128 && stated % 8 === 0 ? stated / 8 : undefined;
  const filters = get("CF");
  const cipher = (key: "StmF" | "StrF"): CipherName => {
    if (version < 4) return "rc4";
    const filter = get(key);
    if (!(filter instanceof PDFName) || filter === name("Identity")) return "none";
    const settings = filters instanceof PDFDict ? resolve(context, filters.get(filter)) : undefined;
    const method = settings instanceof PDFDict ? get("CFM", settings) : undefined;
    if (method === name("AESV3")) return "aes-256";
    if (method === name("AESV2")) return "aes-128";
    if (method === name("V2")) return "rc4";
    if (method === undefined || method === name("None")) return "none";
    throw new UnsupportedProtectionError("Unknown crypt filter method");
  };
  const [streams, strings] = [cipher("StmF"), cipher("StrF")];
  const ids = resolve(context, context.trailerInfo.ID);
  const id = ids instanceof PDFArray && ids.size() > 0 ? resolve(context, ids.get(0)) : undefined;
  const flags = (number("P") ?? 0) | 0;
  return {
    revision,
    algorithm: [streams, strings].includes("aes-256") ? "AES-256" : [streams, strings].includes("aes-128") ? "AES-128" : "RC4",
    permissions: readPermissions(flags, revision),
    flags,
    keyLengths: version === 5 ? [32] : version === 1 ? [5] : [...new Set([statedLength ?? (version === 4 ? 16 : 5), ...(version === 4 ? [16] : [])])],
    streams,
    strings,
    encryptMetadata: version < 4 || get("EncryptMetadata") !== PDFBool.False,
    owner: bytes("O"),
    user: bytes("U"),
    ownerKey: bytes("OE"),
    userKey: bytes("UE"),
    fileId: id instanceof PDFHexString || id instanceof PDFString ? id.asBytes() : EMPTY,
  };
}

// --- Checking a password ------------------------------------------------------

const keyed = (key: Uint8Array, value: number) => key.map((byte) => byte ^ value);

/** Files up to revision 4. */
function legacyAccess(details: EncryptionDetails, password: Uint8Array): Access | undefined {
  const { revision, flags, fileId } = details;
  const [owner, user] = [details.owner.subarray(0, 32), details.user.subarray(0, 32)];
  const rounds = revision >= 3 ? 50 : 0;
  const padded = (value: Uint8Array) => join(value, PADDING).subarray(0, 32);
  const flagBytes = Uint8Array.of(flags, flags >> 8, flags >> 16, flags >> 24);

  const keyFor = (userPassword: Uint8Array, length: number): Uint8Array | undefined => {
    const extra = revision >= 4 && !details.encryptMetadata ? Uint8Array.of(255, 255, 255, 255) : EMPTY;
    let key = md5(padded(userPassword), owner, flagBytes, fileId, extra).subarray(0, length);
    for (let round = 0; round < rounds; round += 1) key = md5(key).subarray(0, length);
    if (revision < 3) return equal(rc4(key, PADDING), user) ? key : undefined;
    let check = md5(PADDING, fileId);
    for (let round = 0; round < 20; round += 1) check = rc4(keyed(key, round), check);
    return equal(check, user.subarray(0, 16)) ? key : undefined;
  };

  for (const length of details.keyLengths) {
    // Writers differ in how much of each digest they feed into the next one.
    for (const taken of new Set([16, length])) {
      let digest = md5(padded(password));
      for (let round = 0; round < rounds; round += 1) digest = md5(digest.subarray(0, taken));
      let userPassword: Uint8Array = owner;
      for (let round = revision >= 3 ? 19 : 0; round >= 0; round -= 1) {
        userPassword = rc4(keyed(digest.subarray(0, length), round), userPassword);
      }
      const key = keyFor(userPassword, length);
      if (key) return { key, level: "owner" };
    }
    const key = keyFor(password, length);
    if (key) return { key, level: "user" };
  }
  return undefined;
}

const sha = async (bits: 256 | 384 | 512, data: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest(`SHA-${bits}`, data));

/** Algorithm 2.B. Revision 5 stopped after the first step. */
async function modernHash(revision: number, password: Uint8Array, salt: Uint8Array, userEntry: Uint8Array): Promise<Uint8Array> {
  let digest = await sha(256, join(password, salt, userEntry));
  if (revision === 5) return digest;
  for (let round = 0, last = 0; round < 64 || last > round - 32; round += 1) {
    const once = join(password, digest, userEntry);
    const repeated = new Uint8Array(once.length * 64);
    for (let index = 0; index < 64; index += 1) repeated.set(once, index * once.length);
    const key = await crypto.subtle.importKey("raw", digest.slice(0, 16), "AES-CBC", false, ["encrypt"]);
    const encrypted = await crypto.subtle.encrypt({ name: "AES-CBC", iv: digest.slice(16, 32) }, key, repeated);
    // Web Crypto adds a block of padding that the algorithm does not have.
    const data = new Uint8Array(encrypted).slice(0, repeated.length);
    const remainder = data.subarray(0, 16).reduce((sum, value) => sum + value, 0) % 3;
    digest = await sha(([256, 384, 512] as const)[remainder], data);
    last = data[data.length - 1];
  }
  return digest.subarray(0, 32);
}

/** Files of revision 5 and 6. */
async function modernAccess(details: EncryptionDetails, password: Uint8Array): Promise<Access | undefined> {
  const { revision, owner, user, ownerKey, userKey } = details;
  if (owner.length < 48 || user.length < 48 || ownerKey.length < 32 || userKey.length < 32) return undefined;
  const userEntry = user.subarray(0, 48);
  for (const [level, entry, wrapped, extra] of [["owner", owner, ownerKey, userEntry], ["user", user, userKey, EMPTY]] as const) {
    if (!equal(await modernHash(revision, password, entry.subarray(32, 40), extra), entry.subarray(0, 32))) continue;
    const wrappingKey = await modernHash(revision, password, entry.subarray(40, 48), extra);
    return { key: aesCbcDecrypt(wrappingKey, new Uint8Array(16), wrapped.subarray(0, 32)), level };
  }
  return undefined;
}

/** Undefined if the password is wrong. The result says whether it is the owner's. */
export async function checkPassword(details: EncryptionDetails, password: string): Promise<Access | undefined> {
  for (const form of passwordForms(password, details.revision)) {
    const access = details.revision >= 5 ? await modernAccess(details, form) : legacyAccess(details, form);
    if (access) return access;
  }
  return undefined;
}

// --- Decrypting ---------------------------------------------------------------

function withoutPadding(data: Uint8Array): Uint8Array {
  const padding = data[data.length - 1];
  return padding >= 1 && padding <= 16 ? data.subarray(0, data.length - padding) : data;
}

export function decryptData(
  cipher: CipherName,
  key: Uint8Array,
  { objectNumber, generationNumber }: { objectNumber: number; generationNumber: number },
  data: Uint8Array,
): Uint8Array {
  if (cipher === "none" || data.length === 0) return data;
  let own = key;
  if (cipher !== "aes-256") {
    const object = Uint8Array.of(objectNumber, objectNumber >> 8, objectNumber >> 16, generationNumber, generationNumber >> 8);
    const salt = cipher === "aes-128" ? Uint8Array.of(0x73, 0x41, 0x6c, 0x54) : EMPTY;
    own = md5(key, object, salt).subarray(0, Math.min(16, key.length + 5));
  }
  if (cipher === "rc4") return rc4(own, data);
  return data.length < 32 ? EMPTY : withoutPadding(aesCbcDecrypt(own, data.subarray(0, 16), data.subarray(16)));
}
