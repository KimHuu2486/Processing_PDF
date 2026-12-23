/** Looks for a text in a finished file the way an attacker would. Needs qpdf and poppler. */
import { inflateSync } from "node:zlib";

import { popplerText, runNative } from "./native";

/** The forms in which a PDF can store a text. */
function encodings(text: string): string[] {
  const latin = Buffer.from(text, "utf8").toString("latin1");
  const utf16 = Buffer.from(text, "utf16le").swap16();
  return [latin, utf16.toString("latin1"), Buffer.from(text, "utf8").toString("hex"), utf16.toString("hex"), [...text].reverse().join("")];
}

/** Names of the places in which the text was found. */
export async function findLeaks(bytes: Uint8Array, secrets: readonly string[]): Promise<string[]> {
  const raw = Buffer.from(bytes).toString("latin1");
  const { outputs } = await runNative(bytes, "qpdf", "--qdf", "--object-streams=disable", "--decode-level=all", "$file", "$dir/out.pdf");
  const decoded = outputs.get("out.pdf")!.toString("latin1");
  // Streams that no object table mentions any more, such as those of earlier revisions.
  const loose = [...raw.matchAll(/stream\r?\n/g)].flatMap((match) => {
    try {
      return [inflateSync(Buffer.from(bytes).subarray(match.index + match[0].length), { finishFlush: 2 }).toString("latin1")];
    } catch {
      return [];
    }
  });
  const text = (await Promise.all([popplerText(bytes), popplerText(bytes, "-raw"), popplerText(bytes, "-layout")])).flat().join("\n");
  const { stdout: details } = await runNative(bytes, "pdfinfo", "-meta", "$file");
  const places: [string, string][] = [["raw bytes", raw], ["decoded file", decoded], ["loose streams", loose.join("\n")], ["pdfinfo", details]];
  const leaks: string[] = [];
  for (const secret of secrets) {
    for (const [place, content] of places) {
      const lower = content.toLowerCase();
      if (encodings(secret).some((form) => lower.includes(form.toLowerCase()))) leaks.push(`${secret} in ${place}`);
    }
    const compact = (value: string) => value.normalize("NFC").replace(/\s+/g, "").toLowerCase();
    if (compact(text).includes(compact(secret))) leaks.push(`${secret} in extracted text`);
  }
  return leaks;
}
