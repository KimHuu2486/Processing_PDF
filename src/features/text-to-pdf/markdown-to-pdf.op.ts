import { marked, type Token, type Tokens } from "marked";

import { savePdf } from "../../pdf/document";
import { defineOperation } from "../../platform/operation";
import { decodeTextFile } from "./decodeText";
import { Layout, type Run, type TextStyle } from "./layout";
import { markdownToPdfOperation, message } from "./operation";

const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™",
  hellip: "…", ndash: "–", mdash: "—", laquo: "«", raquo: "»", times: "×", deg: "°", middot: "·", bull: "•",
};

/** Code points that are no character stay as written. */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (whole, decimal, hex, name) => {
    if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code >= 32 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : whole;
  });
}

/** Only addresses that lead outside the document and cannot run anything. */
function safeLink(href: string): string | undefined {
  try {
    const url = new URL(decodeEntities(href));
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

class MarkdownWriter {
  skippedImages = false;
  skippedHtml = false;

  constructor(private readonly layout: Layout) {}

  private inline(tokens: readonly Token[], style: TextStyle = {}): Run[] {
    const text = (value: string): Run => ({ text: decodeEntities(value).replace(/\s+/g, " ").normalize("NFC"), style });
    return tokens.flatMap((token): Run[] => {
      const inner = (extra: TextStyle) => this.inline(token.type !== "generic" && "tokens" in token ? token.tokens ?? [] : [], { ...style, ...extra });
      switch (token.type) {
        case "strong": return inner({ bold: true });
        case "em": return inner({ italic: true });
        case "del": return inner({ strike: true });
        case "link": return inner({ link: safeLink((token as Tokens.Link).href) ?? style.link });
        case "codespan": return [{ text: (token as Tokens.Codespan).text, style: { ...style, code: true } }];
        case "br": return [{ text: "\n", style }];
        case "checkbox": return [];
        case "image":
          this.skippedImages = true;
          return [text((token as Tokens.Image).text)];
        case "html":
          if (/^<br\s*\/?>$/i.test(token.raw.trim())) return [{ text: "\n", style }];
          this.skippedHtml ||= !token.raw.startsWith("<!--");
          return [];
        case "text":
          return "tokens" in token && token.tokens ? inner({}) : [text((token as Tokens.Text).text)];
        case "escape": return [{ text: (token as Tokens.Escape).text, style }];
        default: return [text(token.raw)];
      }
    });
  }

  blocks(tokens: readonly Token[], gap = this.layout.fontSize * 0.7): void {
    tokens.filter(({ type }) => type !== "space" && type !== "def" && type !== "checkbox").forEach((token, index) => {
      if (index > 0) this.layout.gap(gap);
      this.block(token);
    });
  }

  private block(token: Token): void {
    const { layout } = this;
    switch (token.type) {
      case "heading":
        return layout.heading(this.inline(token.tokens ?? []), (token as Tokens.Heading).depth);
      case "paragraph":
      case "text":
        return layout.paragraph(this.inline("tokens" in token && token.tokens ? token.tokens : [token]));
      case "code":
        return layout.code((token as Tokens.Code).text.replaceAll("\t", "    ").replace(/\n$/, ""));
      case "blockquote":
        return layout.quote(() => this.blocks(token.tokens ?? []));
      case "hr":
        return layout.rule();
      case "list":
        return this.list(token as Tokens.List);
      case "table": {
        const { header, rows, align } = token as Tokens.Table;
        const cells = (row: readonly Tokens.TableCell[]) => row.map((cell) => this.inline(cell.tokens));
        return layout.table({ header: cells(header), rows: rows.map(cells), align: align.map((side) => side ?? "left") });
      }
      case "html":
        this.skippedHtml ||= !/^\s*<!--/.test(token.raw);
        return;
      default:
        return layout.paragraph([{ text: token.raw, style: {} }]);
    }
  }

  private list({ ordered, start, loose, items }: Tokens.List): void {
    const small = this.layout.fontSize * 0.2;
    items.forEach((item, index) => {
      if (index > 0) this.layout.gap(loose ? this.layout.fontSize * 0.6 : small);
      const marker = ordered ? `${Number(start || 1) + index}.` : "•";
      this.layout.listItem(item.task ? `${marker} [${item.checked ? "x" : " "}]` : marker, () =>
        this.blocks(item.tokens, loose ? undefined : small));
    });
  }
}

export default defineOperation(markdownToPdfOperation, async (input, context) => {
  context.progress({ phase: "loading", fraction: null });
  const { text, guessed } = await decodeTextFile(input.file);
  const layout = await Layout.create(input, context);
  const writer = new MarkdownWriter(layout);
  writer.blocks(marked.lexer(text));
  const warnings = layout.finish();
  if (writer.skippedImages) warnings.push(message("text-to-pdf.images-skipped"));
  if (writer.skippedHtml) warnings.push(message("text-to-pdf.html-skipped"));
  if (guessed) warnings.push(message("text-to-pdf.encoding-guessed"));
  return { ...(await savePdf(layout.document, input.outputName, context)), warnings };
});
