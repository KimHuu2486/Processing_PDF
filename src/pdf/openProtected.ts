import {
  type PDFDict, PDFArray, PDFDocument, PDFHexString, PDFName, type PDFObject, PDFParser, PDFRawStream, PDFRef, PDFStream, PDFString,
} from "@cantoo/pdf-lib";

import { describeError, JobError } from "../platform/errors";
import type { InputFile } from "../platform/job";
import { coreMessage } from "../platform/messages";
import { isRestricted, type Permissions, type ProtectionAlgorithm } from "./permissions";
import { type Access, checkPassword, decryptData, type EncryptionDetails, readEncryption, UnsupportedProtectionError } from "./securityHandler";
import { nameText } from "./streams";

export interface Protection {
  readonly algorithm: ProtectionAlgorithm;
  readonly permissions: Permissions;
  /** False if everyone can open the file and only its use is limited. */
  readonly needsPasswordToOpen: boolean;
  /** What the given password is. Undefined if it does not open the file. */
  readonly access: Access["level"] | undefined;
}

export interface OpenedPdf {
  readonly document: PDFDocument;
  /** Undefined if the file was not protected. */
  readonly protection: Protection | undefined;
}

const name = (value: string) => PDFName.of(value);
const TYPE = name("Type");
const FILTER = name("Filter");
const PARAMETERS = name("DecodeParms");

/** A literal string for bytes of any value. */
function literalString(bytes: Uint8Array): PDFString {
  let text = "";
  for (const byte of bytes) {
    const character = String.fromCharCode(byte);
    if (byte === 13) text += "\\r";
    else text += character === "(" || character === ")" || character === "\\" ? `\\${character}` : character;
  }
  return PDFString.of(text);
}

/**
 * Decrypts while reading. pdf-lib can do so itself, but it damages literal
 * strings that hold brackets or backslashes once decrypted, uses the cipher of
 * strings for streams, and decrypts metadata that was never encrypted.
 */
class DecryptingParser extends PDFParser {
  constructor(bytes: Uint8Array, private readonly details: EncryptionDetails, private readonly key: Uint8Array) {
    super(bytes);
  }

  protected override parseString(ref?: PDFRef): PDFString {
    const value = super.parseString();
    return ref ? literalString(this.decryptString(ref, value.asBytes())) : value;
  }

  protected override parseHexString(ref?: PDFRef) {
    const value = super.parseHexString();
    if (!ref) return value;
    return PDFHexString.of(Array.from(this.decryptString(ref, value.asBytes()), (byte) => byte.toString(16).padStart(2, "0")).join(""));
  }

  protected override parseDictOrStream(ref?: PDFRef): PDFDict | PDFStream {
    const object = super.parseDictOrStream(ref);
    if (!ref || !(object instanceof PDFRawStream)) return object;
    const { dict } = object;
    const type = dict.get(TYPE);
    if (type === name("XRef") || (type === name("Metadata") && !this.details.encryptMetadata)) return object;
    if (removeIdentityFilter(dict)) return object;
    return PDFRawStream.of(dict, decryptData(this.details.streams, this.key, ref, object.contents));
  }

  private decryptString(ref: PDFRef, bytes: Uint8Array): Uint8Array {
    return decryptData(this.details.strings, this.key, ref, bytes);
  }
}

/** Removes a Crypt filter without effect. Returns true if the data was therefore not encrypted. */
function removeIdentityFilter(dict: PDFDict): boolean {
  const filters = dict.get(FILTER);
  const first = filters instanceof PDFArray ? filters.asArray()[0] : filters;
  if (nameText(first) !== "Crypt") return false;
  // Other named filters would need their own key; the standard handler only has this one in practice.
  if (filters instanceof PDFArray) {
    filters.remove(0);
    const parameters = dict.get(PARAMETERS);
    if (parameters instanceof PDFArray && parameters.size() > 0) parameters.remove(0);
    else dict.delete(PARAMETERS);
  } else {
    dict.delete(FILTER);
    dict.delete(PARAMETERS);
  }
  return true;
}

async function parse(file: InputFile): Promise<{ bytes: Uint8Array; document: PDFDocument; details: EncryptionDetails | undefined }> {
  const bytes = new Uint8Array(await file.blob.arrayBuffer());
  try {
    const document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, preserveXFA: true });
    return { bytes, document, details: readEncryption(document.context) };
  } catch (error) {
    if (error instanceof UnsupportedProtectionError) {
      throw new JobError("encrypted-pdf", {
        file: file.name, message: coreMessage("core.error.protection-unsupported"), diagnostic: error.message,
      });
    }
    throw new JobError("corrupt-pdf", { file: file.name, diagnostic: describeError(error) });
  }
}

async function describe(details: EncryptionDetails, password: string | undefined) {
  const open = await checkPassword(details, "");
  const access = password ? await checkPassword(details, password) : open;
  const protection: Protection = {
    algorithm: details.algorithm,
    permissions: details.permissions,
    needsPasswordToOpen: !open,
    access: access?.level,
  };
  return { access, protection };
}

/** Reports how a file is protected, without needing its password. */
export async function readProtection(file: InputFile, password?: string): Promise<Protection | undefined> {
  const { details } = await parse(file);
  return details && (await describe(details, password)).protection;
}

/**
 * Opens a file with its password so that its protection can be changed.
 *
 * The standard leaves this to the owner. The password that merely opens a file
 * is enough only if the file limits nothing, because then it already allows
 * everything. An empty password opens files that only have limits, but it is
 * not the owner's, so their limits are not removed without the owner password.
 */
export async function openForProtectionChange(file: InputFile, password: string | undefined): Promise<OpenedPdf> {
  const { bytes, document: source, details } = await parse(file);
  let document = source;
  let protection: Protection | undefined;
  if (details) {
    const found = await describe(details, password);
    protection = found.protection;
    const refuse = (key: "password-needed" | "password-wrong" | "owner-password-needed") =>
      new JobError("encrypted-pdf", { file: file.name, message: coreMessage(`core.error.${key}`) });
    if (!found.access) throw refuse(password ? "password-wrong" : "password-needed");
    if (found.access.level !== "owner" && isRestricted(protection.permissions)) throw refuse("owner-password-needed");
    try {
      document = await decrypt(bytes, details, found.access.key);
    } catch (error) {
      throw new JobError("corrupt-pdf", { file: file.name, diagnostic: describeError(error) });
    }
  }
  if (document.getPageCount() === 0) throw new JobError("empty-pdf", { file: file.name });
  return { document, protection };
}

async function decrypt(bytes: Uint8Array, details: EncryptionDetails, key: Uint8Array): Promise<PDFDocument> {
  const context = await new DecryptingParser(bytes, details, key).parseDocument();
  const { Encrypt } = context.trailerInfo as { Encrypt?: PDFObject };
  if (Encrypt instanceof PDFRef) context.delete(Encrypt);
  delete context.trailerInfo.Encrypt;
  // pdf-lib only creates documents from bytes; the arguments are ignoreEncryption, updateMetadata and preserveXFA.
  return Reflect.construct(PDFDocument, [context, false, false, true]) as PDFDocument;
}
