/** Form values as JSON, XFDF or CSV. Free of PDF engines. Files that are read here are not trusted. */

export type FormDataFormat = "json" | "xfdf" | "csv";
export type DataValue = string | boolean | null | readonly string[];
export type FormData = ReadonlyMap<string, DataValue>;

export const FORM_DATA_LIMITS = { bytes: 10 * 1024 * 1024, fields: 50_000, depth: 32, values: 10_000 } as const;

export class FormDataError extends Error {
  constructor(readonly reason: "format" | "too-large", detail: string) {
    super(detail);
  }
}

const invalid = (detail: string) => new FormDataError("format", detail);

export function writeFormData(data: FormData, format: FormDataFormat): string {
  if (format === "json") return `${JSON.stringify({ fields: Object.fromEntries(data) }, null, 2)}\n`;
  return format === "csv" ? writeCsv(data) : writeXfdf(data);
}

export function parseFormData(bytes: Uint8Array): FormData {
  if (bytes.length > FORM_DATA_LIMITS.bytes) throw new FormDataError("too-large", "size");
  const text = decode(bytes);
  const start = text.trimStart()[0];
  const data = start === "{" ? parseJson(text) : start === "<" ? parseXfdf(text) : parseCsv(text);
  if (data.size > FORM_DATA_LIMITS.fields) throw new FormDataError("too-large", "fields");
  return data;
}

function decode(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw invalid("encoding");
  }
}

// --- JSON ---------------------------------------------------------------------

function parseJson(text: string): FormData {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    // The parser's own message quotes the file.
    throw invalid("JSON syntax");
  }
  const isObject = (value: unknown): value is object => typeof value === "object" && value !== null && !Array.isArray(value);
  const fields = isObject(root) && Object.hasOwn(root, "fields") ? (root as { fields: unknown }).fields : root;
  if (!isObject(fields)) throw invalid("JSON structure");
  const data = new Map<string, DataValue>();
  for (const [key, value] of Object.entries(fields) as [string, unknown][]) {
    if (value === null || typeof value === "string" || typeof value === "boolean") data.set(key, value);
    else if (typeof value === "number") data.set(key, String(value));
    else if (Array.isArray(value) && value.length <= FORM_DATA_LIMITS.values && value.every((item) => typeof item === "string")) data.set(key, value as string[]);
    else throw invalid("JSON value");
  }
  return data;
}

// --- CSV ----------------------------------------------------------------------

const HEADER = ["name", "value"];
const PLAIN_NUMBER = /^[+-]?\d+(?:[.,]\d+)*$/;
/** Spreadsheets run cells that start like this as formulas. */
const FORMULA = /^[=+\-@\t\r]/;

function writeCsv(data: FormData): string {
  const cell = (text: string) => {
    const safe = (FORMULA.test(text) && !PLAIN_NUMBER.test(text)) || /^'+[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const textOf = (value: DataValue) => (Array.isArray(value) ? value.join("\n") : value === null ? "" : String(value));
  const rows = [HEADER, ...[...data].map(([key, value]) => [key, textOf(value)])];
  // The mark tells spreadsheets that the file is UTF-8.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

function parseCsv(text: string): FormData {
  // Spreadsheets of some languages separate cells with semicolons.
  const separator = /^[^\r\n,;]*;/.test(text) ? ";" : ",";
  const rows: string[][] = [[]];
  let index = 0;
  while (index < text.length) {
    let cell = "";
    if (text[index] === '"') {
      for (;;) {
        const end = text.indexOf('"', index + 1);
        if (end < 0) throw invalid("CSV quotes");
        cell += text.slice(index + 1, end);
        index = end + 1;
        if (text[index] !== '"') break;
        cell += '"';
      }
      if (index < text.length && ![separator, "\r", "\n"].includes(text[index])) throw invalid("CSV quotes");
    } else {
      const start = index;
      while (index < text.length && text[index] !== separator && text[index] !== "\r" && text[index] !== "\n") index += 1;
      cell = text.slice(start, index);
    }
    rows.at(-1)!.push(/^'+[=+\-@\t\r]/.test(cell) ? cell.slice(1) : cell);
    if (text[index] === separator) {
      index += 1;
      if (index === text.length || text[index] === "\r" || text[index] === "\n") rows.at(-1)!.push("");
    }
    if (text[index] === "\r" || text[index] === "\n") {
      index += text.startsWith("\r\n", index) ? 2 : 1;
      if (rows.length > FORM_DATA_LIMITS.fields + 1) throw new FormDataError("too-large", "rows");
      rows.push([]);
    }
  }
  const [header, ...body] = rows.filter((row) => row.some((cell) => cell !== ""));
  if (header?.length !== 2 || header.some((cell, at) => cell.trim().toLowerCase() !== HEADER[at])) throw invalid("CSV header");
  const data = new Map<string, DataValue>();
  for (const row of body) {
    if (row.length !== 2) throw invalid("CSV columns");
    data.set(row[0], row[1]);
  }
  return data;
}

// --- XFDF ---------------------------------------------------------------------

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
/** Characters that XML cannot hold in any form. */
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g;

function writeXfdf(data: FormData): string {
  const escape = (text: string) =>
    text.replace(NOT_XML, "").replace(/[&<>"\r\n\t]/g, (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? `&#${character.charCodeAt(0)};`);
  interface Node { values?: readonly string[]; readonly kids: Map<string, Node> }
  const root: Node = { kids: new Map() };
  for (const [key, value] of data) {
    let node = root;
    for (const part of key.split(".")) {
      const next: Node = node.kids.get(part) ?? { kids: new Map() };
      node.kids.set(part, next);
      node = next;
    }
    node.values = Array.isArray(value) ? (value.length > 0 ? value : [""]) : [value === null || value === false ? "Off" : String(value)];
  }
  const write = ({ kids }: Node, indent: string): string =>
    [...kids].map(([part, node]) => {
      const values = (node.values ?? []).map((value) => `${indent}  <value>${escape(value)}</value>\n`).join("");
      return `${indent}<field name="${escape(part)}">\n${values}${write(node, `${indent}  `)}${indent}</field>\n`;
    }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve">\n  <fields>\n${write(root, "    ")}  </fields>\n</xfdf>\n`;
}

function unescapeXml(text: string): string {
  return text.replace(/&([^;&]{0,12});?/g, (whole, body: string) => {
    const number = /^#(?:x([0-9a-f]{1,6})|(\d{1,7}))$/i.exec(body);
    const code = number ? (number[1] ? parseInt(number[1], 16) : Number(number[2])) : -1;
    if (whole.endsWith(";") && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)) return String.fromCodePoint(code);
    // Other entities need a document type, which is not accepted.
    if (whole.endsWith(";") && Object.hasOwn(ENTITIES, body)) return ENTITIES[body];
    throw invalid("XML entity");
  });
}

const TAG = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;

/** Reads only the elements of field values. Document types, and with them entities, are refused. */
function parseXfdf(text: string): FormData {
  const data = new Map<string, DataValue>();
  const open: { tag: string; name?: string; text: string; values: string[] }[] = [];
  let hasRoot = false;
  let index = 0;
  const skipTo = (end: string) => {
    const at = text.indexOf(end, index);
    if (at < 0) throw invalid("XML syntax");
    index = at + end.length;
    return at;
  };
  const addText = (part: string) => {
    const top = open.at(-1);
    if (top?.tag === "value") top.text += part;
    else if (!top && part.trim().replace("\uFEFF", "")) throw invalid("XML syntax");
  };
  const close = () => {
    const { tag, text: content, values, name } = open.pop()!;
    const parent = open.at(-1);
    if (tag === "value" && parent?.tag === "field") {
      if (parent.values.push(content) > FORM_DATA_LIMITS.values) throw new FormDataError("too-large", "values");
    }
    if (tag === "field" && values.length > 0) {
      const path = [...open.filter((item) => item.tag === "field").map((item) => item.name), name].join(".");
      if (path.length > 4096) throw new FormDataError("too-large", "name");
      data.set(path, values.length === 1 ? values[0] : values);
      if (data.size > FORM_DATA_LIMITS.fields) throw new FormDataError("too-large", "fields");
    }
  };
  while (index < text.length) {
    const next = text.indexOf("<", index);
    addText(unescapeXml(text.slice(index, next < 0 ? undefined : next)));
    if (next < 0) break;
    index = next;
    if (text.startsWith("<!--", index)) skipTo("-->");
    else if (text.startsWith("<![CDATA[", index)) {
      const start = index + 9;
      addText(text.slice(start, skipTo("]]>")));
    } else if (text.startsWith("<?", index)) skipTo("?>");
    else {
      TAG.lastIndex = index;
      const match = TAG.exec(text);
      if (!match) throw invalid("XML syntax");
      index = TAG.lastIndex;
      const [, isEnd, qualified, attributes, isEmpty] = match;
      const tag = qualified.slice(qualified.indexOf(":") + 1);
      if (isEnd) {
        if (open.at(-1)?.tag !== tag) throw invalid("XML nesting");
        close();
        continue;
      }
      if (open.length === 0 && (hasRoot || tag !== "xfdf")) throw invalid("XML root");
      hasRoot = true;
      if (open.length >= FORM_DATA_LIMITS.depth) throw new FormDataError("too-large", "depth");
      const label = tag === "field" ? /\sname\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attributes) : null;
      if (tag === "field" && !label) throw invalid("XML field name");
      open.push({ tag, text: "", values: [], ...(label ? { name: unescapeXml(label[1] ?? label[2]) } : {}) });
      if (isEmpty) close();
    }
  }
  if (!hasRoot || open.length > 0) throw invalid("XML syntax");
  return data;
}
