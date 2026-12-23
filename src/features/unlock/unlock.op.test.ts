// @vitest-environment node
import { PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { decodeText } from "../../pdf/bookmarks";
import { withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { decodedPdf, inspectPdf, outputBytes } from "../../test/pdfTools";
import { type QpdfMethod, qpdfEncryptedFile, secretsPdf } from "../../test/protectedPdf";
import unlock from "./unlock.op";

const run = async (file: Awaited<ReturnType<typeof qpdfEncryptedFile>>, password: string) =>
  outputBytes((await runOperation(unlock, { file, password, outputName: "mo.pdf" })).output);

async function expectIntact(bytes: Uint8Array) {
  const { pages, pageCount } = await inspectPdf(bytes);
  expect([pageCount, ...pages]).toEqual([2, "Page text", "Second page"]);
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  expect(document.getTitle()).toBe("Tiêu đề (bản \\ nháp)");
  expect(document.getAuthor()).toBe("A (b) \\ c");
  expect(decodeText(document.catalog.lookup(PDFName.of("Lang")))).toBe("vi-VN");
  const note = document.getPage(0).node.Annots()!.lookup(0, PDFDict);
  expect(decodeText(note.lookup(PDFName.of("Contents")))).toBe("Ghi chú trong trang");
  const text = await decodedPdf(bytes);
  expect(text).toContain("plain metadata");
  expect(text).not.toContain("/Encrypt");
}

const methods: QpdfMethod[] = ["rc4-40", "rc4-128", "aes-128", "aes-256", "aes-256-r5"];

describe.skipIf(withoutNativeTools)("unlock", () => {
  it.each(methods)("reads %s with either password", async (method) => {
    const file = await qpdfEncryptedFile({ method, user: "mo1é", owner: "chu" });
    await expectIntact(await run(file, "mo1é"));
    await expectIntact(await run(file, "chu"));
  });

  it.each(methods)("reads %s in files with and without object streams", async (method) => {
    await expectIntact(await run(await qpdfEncryptedFile({ method, user: "a", owner: "b", before: ["--object-streams=generate"] }), "a"));
    await expectIntact(await run(await qpdfEncryptedFile({ method, user: "a", owner: "b", before: ["--object-streams=disable"] }), "b"));
  });

  it.each(methods)("restores literal strings that %s turned into brackets and backslashes", async (method) => {
    const { blob } = await qpdfEncryptedFile({ method, user: "a", owner: "b", before: ["--object-streams=disable"] });
    // qpdf writes hexadecimal strings. The parser does not depend on offsets, so they can be replaced.
    const source = Buffer.from(await blob.arrayBuffer()).toString("latin1");
    const literal = source.replace(/(?<!<)<([0-9a-f]+)>(?!>)/g, (_, digits: string) =>
      `(${Buffer.from(digits, "hex").toString("latin1").replace(/[()\\]/g, "\\$&").replace(/\r/g, "\\r")})`);
    expect(literal).not.toBe(source);
    await expectIntact(await run(inputFile(new Uint8Array(Buffer.from(literal, "latin1"))), "a"));
  });

  it.each<QpdfMethod>(["aes-128", "aes-256"])("keeps metadata that %s left readable", async (method) => {
    const file = await qpdfEncryptedFile({ method, user: "a", owner: "b", options: ["--cleartext-metadata"] });
    await expectIntact(await run(file, "a"));
  });

  it("accepts a Vietnamese password in the form a keyboard produces", async () => {
    const file = await qpdfEncryptedFile({ method: "aes-256", user: "Mật khẩu", owner: "Chủ sở hữu" });
    await expectIntact(await run(file, "Mật khẩu".normalize("NFD")));
    await expectIntact(await run(file, "Chủ sở hữu"));
  });

  it("does not lift limits without the owner password", async () => {
    for (const method of ["rc4-128", "aes-128", "aes-256"] as const) {
      const options = ["--print=none"];
      const file = await qpdfEncryptedFile({ method, owner: "chu", options }, "han-che.pdf");
      for (const [password, key] of [["", "core.error.owner-password-needed"], ["sai", "core.error.password-wrong"]]) {
        await expect(run(file, password)).rejects.toMatchObject({ code: "encrypted-pdf", info: { message: { key }, file: "han-che.pdf" } });
      }
      await expectIntact(await run(file, "chu"));
      const both = await qpdfEncryptedFile({ method, user: "mo", owner: "chu", options });
      await expect(run(both, "mo")).rejects.toMatchObject({ info: { message: { key: "core.error.owner-password-needed" } } });
    }
  });

  it("tells a missing password from a wrong one, without repeating it", async () => {
    const file = await qpdfEncryptedFile({ method: "aes-256", user: "dung", owner: "chu" });
    await expect(run(file, "")).rejects.toMatchObject({ info: { message: { key: "core.error.password-needed" } } });
    const error = await run(file, "BiMatSai").catch((reason: unknown) => reason);
    expect(JSON.stringify(error) + String(error) + (error as Error).stack).not.toContain("BiMatSai");
    expect(error).toMatchObject({ info: { message: { key: "core.error.password-wrong" } } });
  });

  it("explains files without protection and with other kinds of it", async () => {
    await expect(run(inputFile(await secretsPdf()), "x")).rejects.toMatchObject({ info: { message: { key: "unlock.error.not-protected" } } });
    const document = await PDFDocument.load(await secretsPdf());
    document.context.trailerInfo.Encrypt = document.context.obj({ Filter: "Adobe.PubSec", V: 4 });
    await expect(run(inputFile(await document.save()), "x")).rejects.toMatchObject({ info: { message: { key: "core.error.protection-unsupported" } } });
    await expect(run(inputFile("not a pdf"), "x")).rejects.toMatchObject({ code: "corrupt-pdf" });
  });
});
