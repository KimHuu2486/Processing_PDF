import {
  PDFArray, type PDFContext, PDFDict, type PDFDocument, PDFHexString, PDFName, type PDFObject, PDFSecurity, PDFStream, PDFStreamWriter,
  PDFString, type PDFRef,
} from "@cantoo/pdf-lib";

import type { JobOutput, OperationContext } from "../platform/job";
import type { Permissions } from "./permissions";

export interface NewProtection {
  /** Prepared with `preparePassword`. Without it, everyone can open the file. */
  readonly openPassword?: string;
  readonly ownerPassword: string;
  readonly permissions: Permissions;
}

const name = (value: string) => PDFName.of(value);

/** Encrypts the strings inside one object, apart from the data of a signature. */
function encryptStrings(object: PDFObject, encrypt: (data: Uint8Array) => Uint8Array, done: WeakSet<PDFObject>): void {
  const hidden = (value: PDFString | PDFHexString) =>
    PDFHexString.of(Array.from(encrypt(value.asBytes()), (byte) => byte.toString(16).padStart(2, "0")).join(""));
  const pending: PDFObject[] = [object];
  for (let next = pending.pop(); next; next = pending.pop()) {
    if (done.has(next)) continue;
    if (next instanceof PDFArray || next instanceof PDFDict || next instanceof PDFStream) done.add(next);
    if (next instanceof PDFArray) {
      next.asArray().forEach((value, index, list) => {
        if (value instanceof PDFString || value instanceof PDFHexString) (next as PDFArray).set(index, hidden(value));
        else pending.push(list[index]);
      });
    } else if (next instanceof PDFDict || next instanceof PDFStream) {
      const dict = next instanceof PDFStream ? next.dict : next;
      const isSignature = dict.has(name("ByteRange"));
      for (const [key, value] of dict.entries()) {
        if (value instanceof PDFString || value instanceof PDFHexString) {
          if (!(isSignature && key === name("Contents"))) dict.set(key, hidden(value));
        } else pending.push(value);
      }
    }
  }
}

/** pdf-lib leaves the strings of pages, the catalog and stream dictionaries readable, so this adds them. */
function createWriter(context: PDFContext): PDFStreamWriter {
  const writer = PDFStreamWriter.forContext(context, 50);
  const hook = writer as unknown as { encrypt(ref: PDFRef, object: PDFObject, security: PDFSecurity): void };
  // Called once for each object that is written on its own; the others lie in encrypted object streams.
  const encryptStream = hook.encrypt.bind(writer);
  const done = new WeakSet<PDFObject>();
  hook.encrypt = (ref, object, security) => {
    if (ref === context.trailerInfo.Encrypt) return;
    encryptStrings(object, security.getEncryptFn(ref.objectNumber, ref.generationNumber), done);
    encryptStream(ref, object, security);
  };
  return writer;
}

/** Writes the document with AES-256 (revision 6). The document must not be used afterwards. */
export async function saveProtected(
  document: PDFDocument,
  outputName: string,
  { openPassword, ownerPassword, permissions }: NewProtection,
  progress: OperationContext,
): Promise<JobOutput> {
  progress.progress({ phase: "saving", fraction: null });
  await document.flush();
  const { context } = document;
  const { printing, copying, modifying, annotating, fillingForms, assembling } = permissions;
  context.security = PDFSecurity.create(context, {
    algorithm: "AES-256",
    userPassword: openPassword,
    ownerPassword,
    permissions: {
      printing: printing === "none" ? false : printing === "low" ? "lowResolution" : "highResolution",
      copying,
      modifying,
      annotating,
      fillingForms,
      documentAssembly: assembling,
      contentAccessibility: true,
    },
  }).encrypt();
  const bytes = await createWriter(context).serializeToBuffer();
  const mimeType = "application/pdf";
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType });
  return { files: [{ name: outputName, mimeType, blob }] };
}
