import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { textPdf } from "./pdf";
import { random } from "./random";
import { makePng } from "./raster";

/** F04: files a PDF tool must reject or repair. */
export async function damagedPdfs(seed = 1) {
  const { bytes } = await textPdf({ pages: 2, seed });
  const next = random(seed);
  const badXref = Buffer.from(bytes.toString("latin1").replace(/startxref\n\d+/, "startxref\n7"), "latin1");
  return {
    truncated: bytes.subarray(0, Math.floor(bytes.length / 2)),
    badXref,
    garbage: Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from(Array.from({ length: 512 }, () => Math.floor(next() * 256)))]),
    empty: Buffer.alloc(0),
    /** Not a PDF at all; upload it under a .pdf name. */
    wrongExtension: makePng(),
  };
}

export interface EncryptedFixture {
  bytes: Buffer;
  userPassword: string;
  ownerPassword: string;
}

/** F05: needs qpdf. AES-256 uses random salts, so only its content is reproducible. */
export async function encryptedPdfs(seed = 1) {
  const { bytes } = await textPdf({ pages: 2, seed });
  const directory = await mkdtemp(join(tmpdir(), "f05-"));
  const source = join(directory, "plain.pdf");
  await writeFile(source, bytes);
  const encrypt = async (userPassword: string, bits: number, options: string[] = []): Promise<EncryptedFixture> => {
    const ownerPassword = "owner-secret";
    const target = join(directory, "encrypted.pdf");
    await promisify(execFile)("qpdf", [
      "--allow-weak-crypto", "--encrypt", `--user-password=${userPassword}`, `--owner-password=${ownerPassword}`,
      `--bits=${bits}`, ...options, "--", source, target,
    ]);
    return { bytes: await readFile(target), userPassword, ownerPassword };
  };
  try {
    return {
      userPassword: await encrypt("mat-khau", 256),
      ownerOnly: await encrypt("", 256),
      rc4: await encrypt("mat-khau", 128, ["--use-aes=n"]),
      aes128: await encrypt("mat-khau", 128, ["--use-aes=y"]),
      aes256: await encrypt("mat-khau", 256),
      restricted: await encrypt("", 256, ["--print=none", "--extract=n", "--modify=none"]),
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
