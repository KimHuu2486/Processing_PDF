// @vitest-environment node
import { PDFDocument, PDFHexString, PDFName, PDFString } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";

import { readDataOutput } from "../../pdf/jobData";
import { ALL_PERMISSIONS } from "../../pdf/permissions";
import { popplerText, runNative, withoutNativeTools } from "../../test/native";
import { inputFile, runOperation } from "../../test/operation";
import { outputBytes } from "../../test/pdfTools";
import { qpdfDecrypt, qpdfEncryptedFile, secretsPdf, showEncryption } from "../../test/protectedPdf";
import type { ProtectInput, ProtectionReport } from "./operation";
import protect from "./protect.op";
import readProtection from "./read-protection.op";

const run = async (input: Partial<ProtectInput>) =>
  runOperation(protect, { file: inputFile(await secretsPdf()), outputName: "khoa.pdf", ...input });
const report = async (file: ProtectInput["file"], password?: string) =>
  readDataOutput<ProtectionReport>((await runOperation(readProtection, { file, password })).output);
const keysOf = ({ output }: Awaited<ReturnType<typeof run>>) => output.warnings?.map(({ key }) => key);

describe.skipIf(withoutNativeTools)("protect", () => {
  it("encrypts everything with AES-256", async () => {
    const result = await run({ openPassword: "mo tep", ownerPassword: "chu tep" });
    const bytes = await outputBytes(result.output);
    expect(keysOf(result)).toEqual([]);
    const raw = Buffer.from(bytes).toString("latin1");
    expect(raw).toContain("/AESV3");
    for (const secret of ["vi-VN", "plain metadata", "Page text", PDFHexString.fromText("Ghi chú trong trang").asString(), "Second page"]) {
      expect(raw.toLowerCase()).not.toContain(secret.toLowerCase());
    }
    for (const password of ["mo tep", "chu tep"]) {
      const decoded = await qpdfDecrypt(bytes, password);
      expect(decoded).toContain("/Lang (vi-VN)");
      expect(decoded).toContain("plain metadata");
      expect(decoded.toLowerCase()).toContain(PDFHexString.fromText("Ghi chú trong trang").asString().toLowerCase());
      const { stdout } = await runNative(bytes, "pdftotext", "-upw", password, "-opw", password, "$file", "-");
      expect(stdout).toContain("Page text");
    }
    await expect(runNative(bytes, "qpdf", "--password=sai", "--check", "$file")).rejects.toThrow();
    await expect(runNative(bytes, "qpdf", "--check", "$file")).rejects.toThrow();
    expect(await showEncryption(bytes, "mo tep")).toMatch(/R = 6[\s\S]*print high resolution: allowed[\s\S]*modify anything: allowed/);
  });

  it("writes each permission as qpdf understands it", async () => {
    const allowed = async (change: Partial<typeof ALL_PERMISSIONS>) => {
      const { output } = await run({ ownerPassword: "chu", permissions: { ...ALL_PERMISSIONS, ...change } });
      const text = await showEncryption(output.files[0].blob, "");
      return [...text.matchAll(/^(.*): not allowed$/gm)].map((match) => match[1]);
    };
    expect(await allowed({ printing: "low" })).toEqual(["print high resolution"]);
    expect(await allowed({ printing: "none" })).toEqual(["print low resolution", "print high resolution"]);
    expect(await allowed({ copying: false })).toEqual(["extract for any purpose"]);
    expect(await allowed({ annotating: false, fillingForms: false })).toEqual(["modify forms", "modify annotations", "modify anything"]);
    expect(await allowed({ modifying: false, assembling: false })).toEqual(["modify document assembly", "modify other", "modify anything"]);
  });

  it("opens without a password when only limits are set, and says what limits are worth", async () => {
    const result = await run({ ownerPassword: "chu", permissions: { ...ALL_PERMISSIONS, copying: false } });
    expect(keysOf(result)).toEqual(["protect.warning.limits"]);
    const file = inputFile(await outputBytes(result.output));
    expect(await report(file)).toEqual({
      isProtected: true, algorithm: "AES-256", needsPasswordToOpen: false, access: "user", canChange: false,
      permissions: { ...ALL_PERMISSIONS, copying: false },
    });
    expect(await report(file, "chu")).toMatchObject({ access: "owner", canChange: true });
    expect(await report(file, "sai")).toMatchObject({ access: null, canChange: false });
  });

  it("changes the password of files made by qpdf and keeps their limits", async () => {
    for (const method of ["rc4-128", "aes-128", "aes-256"] as const) {
      const file = await qpdfEncryptedFile({ method, user: "cu", owner: "chu cu", options: ["--extract=n"] });
      const result = await run({ file, currentPassword: "chu cu", openPassword: "moi", ownerPassword: "chu moi" });
      const { blob } = result.output.files[0];
      expect(await qpdfDecrypt(blob, "moi")).toContain("/Lang (vi-VN)");
      expect(await showEncryption(blob, "moi")).toContain("extract for any purpose: not allowed");
      await expect(qpdfDecrypt(blob, "cu")).rejects.toThrow();
      await expect(run({ file, currentPassword: "cu", openPassword: "moi", ownerPassword: "chu moi" }))
        .rejects.toMatchObject({ info: { message: { key: "core.error.owner-password-needed" } } });
      await expect(run({ file, currentPassword: "chu cu", openPassword: "moi" }))
        .rejects.toMatchObject({ info: { message: { key: "protect.error.owner-password" } } });
      await expect(run({ file, openPassword: "moi" }))
        .rejects.toMatchObject({ info: { message: { key: "core.error.password-needed" } } });
    }
  });

  it("stores Vietnamese passwords as the standard says, with a warning", async () => {
    const result = await run({ openPassword: "Mật khẩu số 1".normalize("NFD") });
    expect(keysOf(result)).toEqual(["protect.warning.accents"]);
    const { blob } = result.output.files[0];
    expect(await qpdfDecrypt(blob, "Mật khẩu số 1".normalize("NFC"))).toContain("Page text");
    expect((await runNative(blob, "pdftotext", "-upw", "Mật khẩu số 1", "$file", "-")).stdout).toContain("Page text");
  });

  it("drops a PDF/A claim and warns about a signature", async () => {
    const document = await PDFDocument.load(await secretsPdf());
    const { context, catalog } = document;
    const xmp = '<rdf:Description xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:conformance="B"><pdfaid:part>2</pdfaid:part><dc:title>Giữ</dc:title></rdf:Description>';
    catalog.set(PDFName.of("Metadata"), context.register(context.stream(new TextEncoder().encode(xmp), { Type: "Metadata", Subtype: "XML" })));
    const signature = context.register(context.obj({ Type: "Sig", Filter: "Adobe.PPKLite", ByteRange: [0, 1, 2, 3], Contents: PDFHexString.of("ab12"), Reason: PDFString.of("Ly do") }));
    const field = context.register(context.obj({ FT: "Sig", T: PDFString.of("ky"), V: signature }));
    catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [field], SigFlags: 3 }));
    const result = await run({ file: inputFile(await document.save({ useObjectStreams: false })), openPassword: "a" });
    expect(keysOf(result)).toEqual(["protect.warning.signature", "protect.warning.archive"]);
    const decoded = await qpdfDecrypt(result.output.files[0].blob, "a");
    expect(decoded).not.toMatch(/pdfaid:(part|conformance)/);
    expect(decoded).toContain("Giữ".split("").map((c) => Buffer.from(c).toString("latin1")).join(""));
    expect(decoded).toContain("/Contents <ab12>");
    expect(decoded).toContain("(Ly do)");
  });

  it.each<[Partial<ProtectInput>, string]>([
    [{}, "protect.error.no-password"],
    [{ openPassword: "" }, "protect.error.no-password"],
    [{ ownerPassword: "chu" }, "protect.error.no-password"],
    [{ openPassword: "a", permissions: { ...ALL_PERMISSIONS, copying: false } }, "protect.error.owner-password"],
    [{ openPassword: "a", ownerPassword: "a", permissions: { ...ALL_PERMISSIONS, copying: false } }, "protect.error.owner-password"],
    [{ openPassword: "khóa 🔑" }, "protect.error.password-characters"],
    [{ openPassword: "a".repeat(200) }, "protect.error.password-length"],
    [{ openPassword: "a", permissions: { ...ALL_PERMISSIONS, printing: "x" as "low" } }, "protect.error.permissions"],
  ])("rejects %j", async (input, key) => {
    await expect((async () => run(input))()).rejects.toMatchObject({ code: "invalid-input", info: { message: { key } } });
  });

  it("reports a file without protection", async () => {
    expect(await report(inputFile(await secretsPdf()))).toEqual({ isProtected: false });
  });

  it("keeps text readable for poppler after repeated changes", async () => {
    const first = await run({ openPassword: "1", ownerPassword: "2" });
    const second = await run({ file: inputFile(await outputBytes(first.output)), currentPassword: "1", openPassword: "3" });
    expect((await runNative(second.output.files[0].blob, "pdftotext", "-upw", "3", "$file", "-")).stdout).toContain("Second page");
    await expect(popplerText(second.output.files[0].blob)).rejects.toThrow();
  });
});
