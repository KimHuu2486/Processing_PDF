/**
 * Finds the named resources that a content stream uses.
 *
 * Anything that a viewer might read differently throws UnsafeContentError, so
 * that callers never act on a partial result.
 */

export type ResourceCategory =
  | "ColorSpace"
  | "ExtGState"
  | "Font"
  | "Pattern"
  | "Properties"
  | "Shading"
  | "XObject";

/** Names per category, without the slash and with # escapes decoded. */
export type ResourceNames = ReadonlyMap<ResourceCategory, ReadonlySet<string>>;

export class UnsafeContentError extends Error {}

/** Where a string stands in the content, with its brackets. */
export interface StringRange {
  readonly start: number;
  readonly end: number;
}

export type Operand =
  | { kind: "name"; value: string }
  | { kind: "number"; value: number }
  | { kind: "word"; value: string }
  /** An array or dictionary, reduced to the names and strings in it. */
  | { kind: "compound"; names: string[]; strings: StringRange[] }
  | ({ kind: "string" } & StringRange);

type Token =
  | Exclude<Operand, { kind: "compound" }>
  | { kind: "operator"; value: string }
  | { kind: "open"; value: "[" | "<<" }
  | { kind: "close"; value: "[" | "<<" };

const OPERATORS = new Set(
  (
    "b B b* B* BDC BI BMC BT BX c cm CS cs d d0 d1 Do DP EMC ET EX f F f* G g " +
    "gs h i ID j J K k l m M MP n q Q re RG rg ri s S SC sc SCN scn sh T* Tc " +
    "Td TD Tf Tj TJ TL Tm Tr Ts Tw Tz v w W W* y ' \""
  ).split(" "),
);
const WORDS = new Set(["true", "false", "null"]);

/** Which operand names a resource, counted from the end. */
const RESOURCE_OPERATORS: Readonly<Record<string, [ResourceCategory, number]>> = {
  Do: ["XObject", 1],
  Tf: ["Font", 2],
  gs: ["ExtGState", 1],
  cs: ["ColorSpace", 1],
  CS: ["ColorSpace", 1],
  scn: ["Pattern", 1],
  SCN: ["Pattern", 1],
  sh: ["Shading", 1],
  BDC: ["Properties", 1],
  DP: ["Properties", 1],
};

const MAX_OPERANDS = 64;
/** How far past a possible EI its first operator may end. */
const LOOKAHEAD = 4096;

const code = (character: string) => character.charCodeAt(0);
const WHITESPACE = new Uint8Array(256);
for (const value of [0, 9, 10, 12, 13, 32]) WHITESPACE[value] = 1;
const DELIMITER = new Uint8Array(256);
for (const character of "()<>[]{}/%") DELIMITER[code(character)] = 1;

function isRegular(byte: number | undefined): byte is number {
  return byte !== undefined && !WHITESPACE[byte] && !DELIMITER[byte];
}

export function decodeNameEscapes(name: string): string {
  return name.replace(/#([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

class Lexer {
  constructor(
    readonly bytes: Uint8Array,
    public position = 0,
    private readonly end = bytes.length,
    private readonly comments?: StringRange[],
  ) {}

  peek(): number | undefined {
    return this.position < this.end ? this.bytes[this.position] : undefined;
  }

  skipSpace(): void {
    for (let byte = this.peek(); byte !== undefined; byte = this.peek()) {
      if (byte === code("%")) {
        const start = this.position;
        while (this.position < this.end) {
          const next = this.bytes[this.position];
          if (next === 10 || next === 13) break;
          this.position += 1;
        }
        this.comments?.push({ start, end: this.position });
      } else if (!WHITESPACE[byte]) {
        return;
      } else {
        this.position += 1;
      }
    }
  }

  next(): Token | undefined {
    this.skipSpace();
    const byte = this.peek();
    if (byte === undefined) return undefined;
    if (isRegular(byte)) return this.word(this.regular());

    const start = this.position;
    this.position += 1;
    switch (String.fromCharCode(byte)) {
      case "/":
        return { kind: "name", value: decodeNameEscapes(this.regular()) };
      case "(":
        this.skipString();
        return { kind: "string", start, end: this.position };
      case "[":
        return { kind: "open", value: "[" };
      case "]":
        return { kind: "close", value: "[" };
      case "<":
        if (this.peek() === code("<")) {
          this.position += 1;
          return { kind: "open", value: "<<" };
        }
        this.skipHexString();
        return { kind: "string", start, end: this.position };
      case ">":
        if (this.peek() === code(">")) {
          this.position += 1;
          return { kind: "close", value: "<<" };
        }
    }
    throw new UnsafeContentError("unexpected delimiter");
  }

  private regular(): string {
    let text = "";
    for (let byte = this.peek(); isRegular(byte); byte = this.peek()) {
      text += String.fromCharCode(byte);
      this.position += 1;
    }
    return text;
  }

  private word(text: string): Token {
    if (/^[+\-.\d]+$/.test(text)) {
      return { kind: "number", value: Number.parseFloat(text) };
    }
    if (WORDS.has(text)) return { kind: "word", value: text };
    if (OPERATORS.has(text)) return { kind: "operator", value: text };
    throw new UnsafeContentError("unknown operator");
  }

  private skipString(): void {
    let depth = 1;
    while (this.position < this.end) {
      const byte = this.bytes[this.position];
      this.position += byte === code("\\") ? 2 : 1;
      if (byte === code("(")) depth += 1;
      else if (byte === code(")")) {
        depth -= 1;
        if (depth === 0) return;
      }
    }
    throw new UnsafeContentError("unterminated string");
  }

  private skipHexString(): void {
    for (let byte = this.peek(); byte !== undefined; byte = this.peek()) {
      this.position += 1;
      if (byte === code(">")) return;
      if (!WHITESPACE[byte] && !/[0-9a-f]/i.test(String.fromCharCode(byte))) break;
    }
    throw new UnsafeContentError("invalid hexadecimal string");
  }

  /** Reads one operand, or returns the operator token found instead. */
  operand(): Operand | Extract<Token, { kind: "operator" }> | undefined {
    const first = this.next();
    if (!first) return undefined;
    if (first.kind !== "open" && first.kind !== "close") return first;
    if (first.kind === "close") throw new UnsafeContentError("unbalanced bracket");

    const names: string[] = [];
    const strings: StringRange[] = [];
    const nesting: string[] = [first.value];
    while (nesting.length > 0) {
      const token = this.next();
      if (!token || token.kind === "operator") {
        throw new UnsafeContentError("unterminated array or dictionary");
      }
      if (token.kind === "open") nesting.push(token.value);
      else if (token.kind === "close") {
        if (nesting.pop() !== token.value) {
          throw new UnsafeContentError("unbalanced bracket");
        }
      } else if (token.kind === "name") names.push(token.value);
      else if (token.kind === "string") strings.push({ start: token.start, end: token.end });
    }
    return { kind: "compound", names, strings };
  }
}

/** The bytes that a string in the content stands for. */
export function stringBytes(content: Uint8Array, { start, end }: StringRange): Uint8Array {
  const output: number[] = [];
  if (content[start] === code("<")) {
    const digits = Array.from(content.subarray(start + 1, end - 1), (byte) => String.fromCharCode(byte)).join("").replace(/[^0-9a-f]/gi, "");
    for (let index = 0; index < digits.length; index += 2) output.push(parseInt(digits.slice(index, index + 2).padEnd(2, "0"), 16));
    return Uint8Array.from(output);
  }
  const isOctal = (byte: number) => byte >= 48 && byte <= 55;
  const escapes: Readonly<Record<string, number>> = { n: 10, r: 13, t: 9, b: 8, f: 12 };
  for (let index = start + 1; index < end - 1; index += 1) {
    let byte = content[index];
    if (byte === 13) {
      // Every kind of line end stands for a line feed.
      if (content[index + 1] === 10) index += 1;
      byte = 10;
    } else if (byte === code("\\")) {
      index += 1;
      byte = content[index];
      if (isOctal(byte)) {
        let value = byte - 48;
        for (let count = 1; count < 3 && index + 1 < end - 1 && isOctal(content[index + 1]); count += 1) {
          index += 1;
          value = value * 8 + content[index] - 48;
        }
        byte = value & 255;
      } else if (byte === 13 || byte === 10) {
        if (byte === 13 && content[index + 1] === 10) index += 1;
        continue;
      } else byte = escapes[String.fromCharCode(byte)] ?? byte;
    }
    output.push(byte);
  }
  return Uint8Array.from(output);
}

/** Calls `visit` for each operator. Inline images are skipped, apart from their color space. */
export function visitOperators(
  bytes: Uint8Array,
  visit: (operator: string, operands: readonly Operand[]) => void,
  visitInlineColorSpace: (name: string) => void = () => {},
  comments?: StringRange[],
): void {
  const lexer = new Lexer(bytes, 0, bytes.length, comments);
  let operands: Operand[] = [];
  for (;;) {
    const item = lexer.operand();
    if (!item) return;
    if (item.kind !== "operator") {
      operands.push(item);
      if (operands.length > MAX_OPERANDS) operands = operands.slice(-8);
      continue;
    }
    if (item.value === "BI") skipInlineImage(lexer, visitInlineColorSpace);
    else if (item.value === "ID") {
      throw new UnsafeContentError("image data outside an inline image");
    } else visit(item.value, operands);
    operands = [];
  }
}

function tokenize(bytes: Uint8Array): Map<ResourceCategory, Set<string>> {
  const found = new Map<ResourceCategory, Set<string>>();
  const record = (category: ResourceCategory, name: string): void => {
    const names = found.get(category);
    if (names) names.add(name);
    else found.set(category, new Set([name]));
  };
  visitOperators(
    bytes,
    (operator, operands) => {
      if (!Object.hasOwn(RESOURCE_OPERATORS, operator)) return;
      const [category, fromEnd] = RESOURCE_OPERATORS[operator];
      const operand = operands.at(-fromEnd);
      if (operand?.kind === "name") record(category, operand.value);
    },
    (name) => record("ColorSpace", name),
  );
  return found;
}

// --- Inline images -----------------------------------------------------------

function skipInlineImage(lexer: Lexer, recordColorSpace: (name: string) => void): void {
  const entries = new Map<string, Operand>();
  for (;;) {
    const key = lexer.operand();
    if (key?.kind === "operator" && key.value === "ID") break;
    const value = key?.kind === "name" ? lexer.operand() : undefined;
    if (key?.kind !== "name" || !value || value.kind === "operator") {
      throw new UnsafeContentError("invalid inline image");
    }
    entries.set(key.value, value);
  }
  const entry = (short: string, long: string) => entries.get(short) ?? entries.get(long);
  const colorSpace = entry("CS", "ColorSpace");
  if (colorSpace?.kind === "name") recordColorSpace(colorSpace.value);
  if (colorSpace?.kind === "compound") colorSpace.names.forEach(recordColorSpace);

  const { bytes } = lexer;
  // One whitespace character separates ID from the data; some writers use CRLF.
  const separator = bytes[lexer.position];
  const start = lexer.position + (separator !== undefined && WHITESPACE[separator] ? 1 : 0);
  const filter = entry("F", "Filter");
  const length = statedLength(entries) ?? (filter ? undefined : rawLength(entry));
  if (length !== undefined) {
    for (const from of separator === 13 ? [start, start + 1] : [start]) {
      const end = endMarkerAt(bytes, skipWhitespace(bytes, from + length));
      if (end !== undefined) {
        lexer.position = end;
        return;
      }
    }
  }

  const firstFilter =
    filter?.kind === "name" ? filter.value : filter?.kind === "compound" ? filter.names[0] : "";
  if (/^(A85|ASCII85Decode|AHx|ASCIIHexDecode)$/.test(firstFilter ?? "")) {
    const close = bytes.indexOf(code(">"), start);
    const end = close < 0 ? undefined : endMarkerAt(bytes, skipWhitespace(bytes, close + 1));
    if (end === undefined) throw new UnsafeContentError("unterminated inline image");
    lexer.position = end;
    return;
  }
  lexer.position = findEndMarker(bytes, start);
}

function skipWhitespace(bytes: Uint8Array, from: number): number {
  let position = from;
  while (position < bytes.length && WHITESPACE[bytes[position]]) position += 1;
  return position;
}

/** Returns the position after an EI that stands on its own, if one is here. */
function endMarkerAt(bytes: Uint8Array, position: number): number | undefined {
  return bytes[position] === code("E") &&
    bytes[position + 1] === code("I") &&
    !isRegular(bytes[position + 2])
    ? position + 2
    : undefined;
}

function statedLength(entries: ReadonlyMap<string, Operand>): number | undefined {
  const length = entries.get("L") ?? entries.get("Length");
  return length?.kind === "number" && length.value >= 0 ? length.value : undefined;
}

function rawLength(
  entry: (short: string, long: string) => Operand | undefined,
): number | undefined {
  const numeric = (operand: Operand | undefined) =>
    operand?.kind === "number" ? operand.value : undefined;
  const mask = entry("IM", "ImageMask");
  const isMask = mask?.kind === "word" && mask.value === "true";
  const colorSpace = entry("CS", "ColorSpace");
  const space =
    colorSpace?.kind === "name"
      ? colorSpace.value
      : colorSpace?.kind === "compound" ? colorSpace.names[0] : undefined;
  const components = isMask
    ? 1
    : { G: 1, DeviceGray: 1, I: 1, Indexed: 1, RGB: 3, DeviceRGB: 3, CMYK: 4, DeviceCMYK: 4 }[
        space ?? ""
      ];
  const width = numeric(entry("W", "Width"));
  const height = numeric(entry("H", "Height"));
  const depth = isMask ? 1 : numeric(entry("BPC", "BitsPerComponent"));
  if (!components || !width || !height || !depth) return undefined;
  return Math.ceil((width * components * depth) / 8) * height;
}

/**
 * Compressed data can contain "EI" too. The real one is followed by content:
 * bytes that are plainly binary mean the search goes on, and readable bytes
 * that are not content make the stream unsafe.
 */
function findEndMarker(bytes: Uint8Array, start: number): number {
  for (
    let position = bytes.indexOf(code("E"), start);
    position >= 0;
    position = bytes.indexOf(code("E"), position + 1)
  ) {
    const end = endMarkerAt(bytes, position);
    if (end === undefined) continue;
    try {
      const lookahead = new Lexer(bytes, end, Math.min(bytes.length, end + LOOKAHEAD));
      for (let item = lookahead.operand(); item; item = lookahead.operand()) {
        if (item.kind === "operator") break;
      }
      return end;
    } catch (error) {
      if (!(error instanceof UnsafeContentError)) throw error;
      if (startsReadable(bytes, skipWhitespace(bytes, end))) throw error;
    }
  }
  throw new UnsafeContentError("unterminated inline image");
}

function startsReadable(bytes: Uint8Array, start: number): boolean {
  let position = start;
  do {
    if (!(bytes[position] > 0x20 && bytes[position] < 0x7f)) return false;
    position += 1;
  } while (isRegular(bytes[position]));
  return true;
}

// --- Streams split over a /Contents array -------------------------------------

export function join(parts: readonly Uint8Array[], separator: readonly number[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length + separator.length, 0);
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    joined.set(separator, offset + part.length);
    offset += part.length + separator.length;
  }
  return joined;
}

/**
 * Viewers disagree on whether consecutive streams are separated, which matters
 * when a token is split between them. Names from every valid reading count.
 */
export function findResourceNames(parts: readonly Uint8Array[]): ResourceNames {
  const filled = parts.filter((part) => part.length > 0);
  if (filled.length === 0) return new Map();
  if (filled.length === 1) return tokenize(filled[0]);

  const readings = [join(filled, [10])];
  const isAmbiguous = filled.some(
    (part, index) =>
      index > 0 &&
      !WHITESPACE[part[0]] &&
      !WHITESPACE[filled[index - 1][filled[index - 1].length - 1]],
  );
  if (isAmbiguous) readings.push(join(filled, []));

  const result = new Map<ResourceCategory, Set<string>>();
  let failure: unknown;
  let succeeded = false;
  for (const reading of readings) {
    try {
      for (const [category, names] of tokenize(reading)) {
        result.set(category, new Set([...(result.get(category) ?? []), ...names]));
      }
      succeeded = true;
    } catch (error) {
      if (!(error instanceof UnsafeContentError)) throw error;
      failure = error;
    }
  }
  if (!succeeded) throw failure;
  return result;
}

// --- Graphics state balance ---------------------------------------------------

export interface StateBalance {
  /** `q` operators needed in front so that every `Q` has a partner. */
  readonly missingSaves: number;
  /** `Q` operators needed behind so that every `q` has a partner. */
  readonly missingRestores: number;
}

/**
 * Counts saved states that content leaves open. Whatever is drawn after such
 * content would inherit its scale and clipping. Unreadable content counts as
 * balanced.
 */
export function stateBalance(parts: readonly Uint8Array[]): StateBalance {
  const lexer = new Lexer(join(parts, [10]));
  let depth = 0;
  let lowest = 0;
  try {
    for (let item = lexer.operand(); item; item = lexer.operand()) {
      if (item.kind !== "operator") continue;
      if (item.value === "BI") skipInlineImage(lexer, () => {});
      else if (item.value === "q") depth += 1;
      else if (item.value === "Q") lowest = Math.min(lowest, (depth -= 1));
    }
  } catch (error) {
    if (!(error instanceof UnsafeContentError)) throw error;
    return { missingSaves: 0, missingRestores: 0 };
  }
  return { missingSaves: -lowest || 0, missingRestores: depth - lowest };
}
