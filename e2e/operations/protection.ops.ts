// Passwords in real browsers: Web Crypto, and files that qpdf wrote and reads.
import { qpdfDecrypt, qpdfEncrypt, type QpdfMethod, secretsPdf } from "../../src/test/protectedPdf";
import { validatePdf } from "../support/validate-pdf";
import { expect, test } from "./operations";

test("protects with a Vietnamese password that qpdf accepts, then removes it", async ({ operations }) => {
  await operations.addFile("goc.pdf", await secretsPdf());
  const locked = await operations.run("protect", { file: { $file: "goc.pdf" }, openPassword: "Mật khẩu", outputName: "khoa.pdf" });
  expect(locked.warnings.map(({ key }) => key)).toEqual(["protect.warning.accents"]);
  expect(await qpdfDecrypt(locked.files[0].bytes, "Mật khẩu")).toContain("/Lang (vi-VN)");

  await operations.addFile("khoa.pdf", locked.files[0].bytes);
  expect(await operations.fail("unlock", { file: { $file: "khoa.pdf" }, password: "sai", outputName: "mo.pdf" }))
    .toMatchObject({ code: "encrypted-pdf", key: "core.error.password-wrong" });
  const opened = await operations.run("unlock", { file: { $file: "khoa.pdf" }, password: "Mật khẩu", outputName: "mo.pdf" });
  expect((await validatePdf(opened.files[0].bytes)).pages[0]).toContain("Page text");
});

for (const method of ["rc4-128", "aes-128", "aes-256"] satisfies QpdfMethod[]) {
  test(`opens ${method} files made by qpdf`, async ({ operations }) => {
    await operations.addFile("qpdf.pdf", await qpdfEncrypt(await secretsPdf(), { method, user: "mo", owner: "chu", options: ["--print=none"] }));
    const input = { file: { $file: "qpdf.pdf" }, outputName: "mo.pdf" };
    expect((await operations.fail("unlock", { ...input, password: "mo" })).key).toBe("core.error.owner-password-needed");
    const { files } = await operations.run("unlock", { ...input, password: "chu" });
    expect((await validatePdf(files[0].bytes)).pages[1]).toContain("Second page");
  });
}
