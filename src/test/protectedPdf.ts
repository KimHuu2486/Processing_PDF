/** Protected files made and read by qpdf and poppler, which share no code with this project. */
import { PDFDocument, PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";

import { inputFile } from "./operation";
import { runNative } from "./native";

export type QpdfMethod = "rc4-40" | "rc4-128" | "aes-128" | "aes-256" | "aes-256-r5";

const METHODS: Record<QpdfMethod, readonly string[]> = {
  "rc4-40": ["40"],
  "rc4-128": ["128", "--use-aes=n"],
  "aes-128": ["128", "--use-aes=y"],
  "aes-256": ["256"],
  "aes-256-r5": ["256", "--force-R5"],
};

/** Strings in every kind of place, with bytes that literal strings must escape. */
export async function secretsPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const { context, catalog } = document;
  const page = document.addPage([300, 200]);
  page.drawText("Page text", { x: 20, y: 100, size: 14 });
  page.node.set(PDFName.of("Annots"), context.obj([
    { Type: "Annot", Subtype: "Text", Rect: [0, 0, 20, 20], Contents: PDFHexString.fromText("Ghi chú trong trang") },
  ]));
  document.addPage([300, 200]).drawText("Second page", { x: 20, y: 100, size: 14 });
  document.setTitle("Tiêu đề (bản \\ nháp)");
  document.setAuthor("A (b) \\ c");
  catalog.set(PDFName.of("Lang"), PDFString.of("vi-VN"));
  const metadata = context.stream("<x:xmpmeta xmlns:x=\"adobe:ns:meta/\">plain metadata</x:xmpmeta>", { Type: "Metadata", Subtype: "XML" });
  catalog.set(PDFName.of("Metadata"), context.register(metadata));
  return document.save();
}

export async function qpdfEncrypt(
  bytes: Uint8Array,
  { method, user = "", owner = "", options = [], before = [] }:
    { method: QpdfMethod; user?: string; owner?: string; options?: readonly string[]; before?: readonly string[] },
): Promise<Uint8Array> {
  const { outputs } = await runNative(
    bytes, "qpdf", "--allow-weak-crypto", ...before,
    "--encrypt", user, owner, ...METHODS[method], ...(method.startsWith("aes-256") ? ["--allow-insecure"] : []), ...options, "--", "$file", "$dir/out.pdf",
  );
  return new Uint8Array(outputs.get("out.pdf")!);
}

export async function qpdfEncryptedFile(options: Parameters<typeof qpdfEncrypt>[1], name?: string) {
  return inputFile(await qpdfEncrypt(await secretsPdf(), options), name);
}

/** Decrypted and uncompressed by qpdf. Fails on a wrong password or a warning. */
export async function qpdfDecrypt(bytes: Uint8Array | Blob, password: string): Promise<string> {
  await runNative(bytes, "qpdf", `--password=${password}`, "--check", "$file");
  const { outputs } = await runNative(
    bytes, "qpdf", `--password=${password}`, "--decrypt", "--qdf", "--object-streams=disable", "$file", "$dir/out.pdf",
  );
  return outputs.get("out.pdf")!.toString("latin1");
}

export async function showEncryption(bytes: Uint8Array | Blob, password: string): Promise<string> {
  return (await runNative(bytes, "qpdf", `--password=${password}`, "--show-encryption", "$file")).stdout;
}
