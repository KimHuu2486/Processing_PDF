// @vitest-environment node
import { degrees, PDFDocument, PDFName, PDFString } from "@cantoo/pdf-lib";
import { afterEach, describe, expect, it, vi } from "vitest";

import { navigationPdf } from "../../../e2e/fixtures/pdf";
import { qpdfEncrypt, secretsPdf } from "../../test/protectedPdf";

await import("pdfjs-dist/legacy/build/pdf.mjs");
// @ts-expect-error PDF.js does not publish declarations for its worker entry.
await import("pdfjs-dist/build/pdf.worker.mjs");
const { openViewerFile, readLinks, readOutline, readPageSizes, resolveTarget, turnShare } = await import("./viewerDocument");

const refuse = async () => null;
const open: { close: () => Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map(({ close }) => close()));
});
async function openBytes(bytes: Uint8Array, ask: Parameters<typeof openViewerFile>[2] = refuse) {
  const opened = await openViewerFile(
    new File([new Uint8Array(bytes)], "a.pdf", { type: "application/pdf" }),
    new AbortController().signal,
    ask,
  );
  open.push(opened);
  return opened;
}

async function linkPdf(actions: Record<string, unknown>[]) {
  const document = await PDFDocument.create();
  const page = document.addPage([200, 400]);
  const { context } = document;
  page.node.set(
    PDFName.of("Annots"),
    context.obj(actions.map((extra) => ({ Type: "Annot", Subtype: "Link", Rect: [20, 300, 120, 320], ...extra })) as never),
  );
  document.addPage([200, 400]);
  return document.save();
}
const uri = (value: string) => ({ A: { S: "URI", URI: PDFString.of(value) } });

describe("openViewerFile", () => {
  it("opens a file and tells how many pages it has", async () => {
    const { pageCount, file } = await openBytes((await navigationPdf()).bytes);
    expect(pageCount).toBe(3);
    expect(file.name).toBe("a.pdf");
  });

  it("asks for the password again until it is right", async () => {
    const bytes = await qpdfEncrypt(await secretsPdf(), { method: "aes-256", user: "đúng", owner: "chủ" });
    const ask = vi.fn(async (_name: string, isRetry: boolean) => (isRetry ? "đúng" : "sai"));
    expect((await openBytes(bytes, ask)).pageCount).toBe(2);
    expect(ask.mock.calls.map((call) => call.slice(0, 2))).toEqual([["a.pdf", false], ["a.pdf", true]]);
  });

  it("says that a password is needed when the user gives none", async () => {
    const bytes = await qpdfEncrypt(await secretsPdf(), { method: "aes-128", user: "x", owner: "y" });
    await expect(openBytes(bytes)).rejects.toMatchObject({
      code: "encrypted-pdf",
      info: { message: { key: "core.error.password-needed" } },
    });
  });

  it("refuses files that are not PDF", async () => {
    await expect(openViewerFile(new File(["x"], "a.txt"), new AbortController().signal, refuse)).rejects.toMatchObject({
      code: "unsupported-file",
    });
  });
});

describe("readPageSizes", () => {
  it("gives the size of each page as it is shown", async () => {
    const source = await PDFDocument.create();
    source.addPage([200, 400]);
    source.addPage([200, 400]).setRotation(degrees(90));
    const { document } = await openBytes(await source.save());
    expect(await readPageSizes(document, 1, 2)).toEqual([
      { width: 200, height: 400 },
      { width: 400, height: 200 },
    ]);
  });
});

describe("links", () => {
  const linksOf = async (actions: Record<string, unknown>[]) =>
    readLinks(await (await openBytes(await linkPdf(actions))).document.getPage(1), 0);

  it("keep web and mail addresses, with their place on the page", async () => {
    const [web, mail] = await linksOf([uri("https://example.com/a"), uri("mailto:a@example.com")]);
    expect(web).toMatchObject({ kind: "web", address: "https://example.com/a" });
    expect(web.area).toEqual({ x: 0.1, y: 0.2, width: 0.5, height: 0.05 });
    expect(mail).toMatchObject({ kind: "web", address: "mailto:a@example.com" });
  });

  it("drop everything that could run or open something else", async () => {
    expect(
      await linksOf([
        uri("javascript:alert(1)"),
        uri("file:///etc/passwd"),
        uri("ftp://example.com/x"),
        uri("tel:123"),
        uri("data:text/html,x"),
        { A: { S: "JavaScript", JS: PDFString.of("app.alert(1)") } },
        { A: { S: "Launch", F: PDFString.of("calc.exe") } },
        { A: { S: "SubmitForm", F: PDFString.of("https://example.com/") } },
      ]),
    ).toEqual([]);
  });

  it("lead to a place in the document", async () => {
    const { document } = await openBytes((await navigationPdf()).bytes);
    const links = await readLinks(await document.getPage(1), 0);
    const inside = links.find(({ kind }) => kind === "page");
    if (inside?.kind !== "page") throw new Error("no link inside the document");
    expect(await resolveTarget(document, inside.target, 0)).toEqual({ page: 2, y: null });
  });

  it("understand the actions for the next and the last page", async () => {
    const links = await linksOf([{ A: { S: "Named", N: "LastPage" } }, { A: { S: "Named", N: "Print" } }]);
    expect(links).toHaveLength(1);
    const { document } = await openBytes(await linkPdf([]));
    expect(await resolveTarget(document, { action: "LastPage" }, 0)).toEqual({ page: 1, y: null });
    expect(await resolveTarget(document, { action: "NextPage" }, 0)).toEqual({ page: 1, y: null });
    expect(await resolveTarget(document, { action: "PrevPage" }, 0)).toEqual({ page: 0, y: null });
  });

  it("find the height on the page, and ignore targets that do not exist", async () => {
    const { document } = await openBytes(await linkPdf([]));
    expect(await resolveTarget(document, { dest: [1, { name: "XYZ" }, 0, 300, null] }, 0)).toEqual({ page: 1, y: 0.25 });
    expect(await resolveTarget(document, { dest: [9, { name: "Fit" }] }, 0)).toBeNull();
    expect(await resolveTarget(document, { dest: "missing" }, 0)).toBeNull();
  });
});

describe("readOutline", () => {
  it("keeps the tree and which branches start open", async () => {
    const { document } = await openBytes((await navigationPdf()).bytes);
    expect(await readOutline(document)).toMatchObject([
      { title: "Chương 1", isOpen: true, children: [{ title: "Mục 1.1", children: [] }] },
    ]);
  });

  it("is empty for a file without bookmarks", async () => {
    expect(await readOutline((await openBytes(await linkPdf([]))).document)).toEqual([]);
  });
});

describe("turnShare", () => {
  it("follows a spot of the page when the view is turned", () => {
    expect(turnShare({ x: 0.1, y: 0.2 }, 0)).toEqual({ x: 0.1, y: 0.2 });
    expect(turnShare({ x: 0.1, y: 0.2 }, 90)).toEqual({ x: 0.8, y: 0.1 });
    expect(turnShare({ x: 0.1, y: 0.2 }, 180)).toEqual({ x: 0.9, y: 0.8 });
    expect(turnShare({ x: 0.1, y: 0.2 }, 270)).toEqual({ x: 0.2, y: 0.9 });
  });
});
