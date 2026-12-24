import { JobError } from "../../platform/errors";
import type { InputFile } from "../../platform/job";
import { message } from "./operation";

export interface DecodedText {
  /** In NFC, with \n line ends and without control characters. */
  readonly text: string;
  /** The file is in no Unicode encoding, so letters can be wrong. */
  readonly guessed: boolean;
}

function decode(bytes: Uint8Array): DecodedText {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes), guessed: false };
  if (a === 0xfe && b === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes), guessed: false };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), guessed: false };
  } catch {
    // Vietnamese Windows. Western letters are nearly all the same in it.
    return { text: new TextDecoder("windows-1258").decode(bytes), guessed: true };
  }
}

export async function decodeTextFile({ blob, name }: InputFile): Promise<DecodedText> {
  const { text, guessed } = decode(new Uint8Array(await blob.arrayBuffer()));
  // Text files hold no zero characters; almost every other format does.
  if (text.includes("\0")) {
    throw new JobError("unsupported-file", { message: message("text-to-pdf.not-text"), file: name });
  }
  const clean = [...text.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "").normalize("NFC")]
    .filter((character) => character >= " " ? character !== "\x7f" : "\n\t\f".includes(character))
    .join("");
  if (!clean.trim()) {
    throw new JobError("invalid-input", { message: message("text-to-pdf.empty"), file: name });
  }
  return { text: clean, guessed };
}
