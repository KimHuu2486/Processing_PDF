// @vitest-environment node
import { globSync, readFileSync } from "node:fs";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import type { Catalog } from "./messages";

const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const WORD = /\p{L}{2,}/u;
/** Props and fields whose text people read or hear. */
const SHOWN = /^(aria-label|aria-description|aria-roledescription|alt|title|placeholder|label|text|help|description|note|heading)$/;
/** The value of a prop, names of formats, languages and products, and the tokens that people type in either language. */
const NAMES = new Set(["always", "CSV", "JSON", "XFDF", "PDF Tools", "Tiếng Việt", "{tổng}", "{ngày}"]);
/** Messages that are right in both languages: names of formats and products, and measures. */
const SAME_IN_BOTH = new Set([
  "core.app.tool-title",
  "core.ui.byline",
  "core.ui.menu",
  "core.ui.product",
  "metadata.size",
  "pdf-to-images.format.jpg",
  "pdf-to-images.format.png",
  "pdf-to-images.format.webp",
  "scan-to-pdf.camera",
  "text-to-pdf.format.md",
  "text-to-pdf.page-size.letter",
]);
/** An identifier or a message key, as in `label: "page-size.paper"`. */
const CODE = /^[a-z][a-z\d-]*(\.[a-z\d-]+)*$/;

/** Texts in the source of a screen that do not come from the messages. */
export function fixedTexts(path: string, source: string): string[] {
  const found: string[] = [];
  const report = (text: string) => {
    if (WORD.test(text) && !NAMES.has(text.trim())) found.push(`${path}: ${text.trim()}`);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) report(node.text);
    else if (ts.isStringLiteralLike(node)) {
      const { parent } = node;
      const holder = ts.isJsxExpression(parent) ? parent.parent : parent;
      const isShown =
        (ts.isJsxAttribute(holder) && SHOWN.test(holder.name.getText())) ||
        (ts.isPropertyAssignment(holder) &&
          path.endsWith(".tsx") &&
          SHOWN.test(holder.name.getText()) &&
          !CODE.test(node.text)) ||
        (ts.isJsxExpression(parent) && (ts.isJsxElement(holder) || ts.isJsxFragment(holder)));
      if (isShown || VIETNAMESE.test(node.text)) report(node.text);
    } else if (ts.isTemplateExpression(node)) {
      const text = [node.head, ...node.templateSpans.map((span) => span.literal)].map((part) => part.text).join(" ");
      if (VIETNAMESE.test(text)) report(text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found;
}

describe("untranslated text", () => {
  it("is found in every place that shows text", () => {
    const source = `<><p>Save</p><a aria-label="Close" /><b>{"Open"}</b><i title={"Tip"} />{f({ label: "Go" })}{g("Lưu")}<hr className="flex" /></>`;
    expect(fixedTexts("a.tsx", source)).toEqual(
      ["Save", "Close", "Open", "Tip", "Go", "Lưu"].map((text) => `a.tsx: ${text}`),
    );
  });

  it("is not in any screen", () => {
    const paths = globSync("src/{app,features,ui,platform,offline}/**/*.{ts,tsx}").filter(
      // The gallery is a page for developers. Manifests and messages hold both languages.
      (path) => !/\.test\.|\/gallery\/|\/tool\.ts$|\/messages(\.\w+)?\.ts$|\/messages\/|\.d\.ts$/.test(path),
    );
    expect(paths.length).toBeGreaterThan(100);
    expect(paths.flatMap((path) => fixedTexts(path, readFileSync(path, "utf8")))).toEqual([]);
  });

  it("does not hide in a message that was copied to the other language", () => {
    const catalogs = import.meta.glob<Catalog>(["../features/*/messages.*.ts", "./messages/core.*.ts"], {
      eager: true,
      import: "default",
    });
    const same = Object.entries(catalogs)
      .filter(([path]) => path.includes(".vi."))
      .flatMap(([path, vi]) => {
        const en = catalogs[path.replace(".vi.", ".en.")];
        return Object.keys(vi).filter((key) => !SAME_IN_BOTH.has(key) && vi[key] === en[key] && WORD.test(vi[key].replace(/\{\w+\}/g, "")));
      });
    expect(same).toEqual([]);
  });
});
