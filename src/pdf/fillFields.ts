import { PDFArray, PDFBool, PDFDict, type PDFDocument, PDFHexString, PDFName } from "@cantoo/pdf-lib";

import { drawBox, drawValue, FieldFont, hasStateDrawing, linesOf } from "./fieldAppearance";
import { FIELD_FLAGS, type FieldValue, formOf, type FormField, inherited, isSingleBox, readValue } from "./formFields";
import { resolve } from "./pageResources";
import { nameText } from "./streams";

const name = (value: string) => PDFName.of(value);
const MAX_TEXT = 100_000;

export type ValueProblem =
  /** The field cannot take a value: a button, a signature, a password or a file. */
  | "unsupported"
  | "read-only"
  /** Not one of the choices, or of the wrong type. */
  | "choice"
  | "too-long"
  /** Letters that the font does not have. */
  | "characters";

/** Turns what a data file or a caller holds into a value of the field, or names the problem. */
export function parseValue(field: FormField, input: unknown): { value: FieldValue } | { problem: ValueProblem } {
  const { kind, flags, options, maxLength } = field;
  const has = (flag: number) => (flags & flag) !== 0;
  if (kind === "button" || kind === "signature" || (kind === "text" && has(FIELD_FLAGS.password | FIELD_FLAGS.fileSelect))) return { problem: "unsupported" };
  if (has(FIELD_FLAGS.readOnly)) return { problem: "read-only" };
  const single = Array.isArray(input) && input.length <= 1 && kind !== "list" ? (input[0] ?? "") : input;
  if (isSingleBox(field)) {
    if (typeof single === "boolean") return { value: single };
    if (single === null || single === "" || single === "Off" || single === "false") return { value: false };
    return single === "true" || (typeof single === "string" && options.some(({ value }) => value === single)) ? { value: true } : { problem: "choice" };
  }
  const match = (text: unknown) => (options.find(({ value }) => value === text) ?? options.find(({ label }) => label === text))?.value;
  if (kind === "radio" || kind === "checkbox") {
    if (single === null || single === "" || single === "Off") return { value: null };
    const state = match(single);
    return state === undefined ? { problem: "choice" } : { value: state };
  }
  if (kind === "list") {
    const items = (Array.isArray(input) ? input : [input]).filter((item) => item !== "" && item !== null);
    const values = items.map(match);
    if (values.some((value) => value === undefined) || (values.length > 1 && !has(FIELD_FLAGS.multiSelect))) return { problem: "choice" };
    return { value: [...new Set(values as string[])] };
  }
  const text = single === null ? "" : typeof single === "number" ? String(single) : single;
  if (typeof text !== "string") return { problem: "choice" };
  if (kind === "dropdown") {
    const value = text === "" ? "" : match(text);
    if (value !== undefined) return { value };
    if (!has(FIELD_FLAGS.edit)) return { problem: "choice" };
  }
  const composed = text.normalize("NFC");
  if ([...composed].length > Math.min(MAX_TEXT, maxLength ?? MAX_TEXT)) return { problem: "too-long" };
  return { value: composed };
}

/** Writes values and their drawings. Keeps one font for all of them. */
export class FieldWriter {
  private readonly fonts: FieldFont;
  constructor(private readonly document: PDFDocument) {
    this.fonts = new FieldFont(document);
  }

  /** Characters that would show as empty boxes. */
  async missingCharacters(value: FieldValue): Promise<string> {
    const text = typeof value === "string" ? linesOf(value).join("") : "";
    // Avoids loading the font for plain text.
    return /^[\x20-\x7e]*$/.test(text) ? "" : (await this.fonts.get()).missingCharacters(text);
  }

  async write(field: FormField, value: FieldValue): Promise<void> {
    const { document } = this;
    const { context } = document;
    if (field.kind === "checkbox" || field.kind === "radio") {
      const state = value === true ? (field.options[0]?.value ?? "Yes") : typeof value === "string" ? value : "Off";
      this.store(field, state === "Off" ? undefined : name(state));
      for (const { dict, onState } of field.widgets) {
        const own = onState ?? (isSingleBox(field) ? (field.options[0]?.value ?? "Yes") : undefined);
        if (own && !hasStateDrawing(document, dict, own)) drawBox(document, field.kind, dict, own);
        dict.set(name("AS"), name(own === state ? state : "Off"));
      }
      return;
    }
    const texts = typeof value === "string" ? [value] : Array.isArray(value) ? (value as string[]) : [];
    const isEmpty = texts.every((text) => text === "");
    const encoded = texts.map((text) => PDFHexString.fromText(text.replace(/\r\n|\n/g, "\r")));
    this.store(field, isEmpty ? undefined : encoded.length > 1 ? context.obj(encoded) : encoded[0]);
    if (field.kind === "list" || field.kind === "dropdown") {
      const indices = texts.map((text) => field.options.findIndex((option) => option.value === text)).filter((index) => index >= 0);
      for (const dict of field.dicts) {
        if (field.kind === "list" && indices.length > 0) dict.set(name("I"), context.obj(indices.sort((a, b) => a - b)));
        else dict.delete(name("I"));
      }
    }
    await drawValue(document, field, field.kind === "list" ? texts : (texts[0] ?? ""), this.fonts);
  }

  /** Draws the value that the field holds. False if the font lacks some of its letters. */
  async redraw(field: FormField): Promise<boolean> {
    const value = readValue(this.document, field);
    if (await this.missingCharacters(value)) return false;
    await drawValue(this.document, field, value as string | readonly string[], this.fonts);
    return true;
  }

  private store({ dicts, widgets, kind }: FormField, value: PDFHexString | PDFArray | PDFName | undefined): void {
    for (const dict of dicts) {
      dict.delete(name("RV"));
      if (value) dict.set(name("V"), value);
      else if (kind === "checkbox" || kind === "radio") dict.set(name("V"), name("Off"));
      else {
        dict.delete(name("V"));
        // A group above may hold a value that would show through.
        if (inherited(this.document, dict, "V")) dict.set(name("V"), PDFHexString.of(""));
      }
    }
    // Values belong to the field. Copies in its boxes would win in some viewers.
    for (const { dict } of widgets) if (!dicts.includes(dict)) dict.delete(name("V"));
  }

  /**
   * Leaves a form whose stored drawings are complete, so that viewers do not
   * redraw them in fonts without Vietnamese letters. Removes the second
   * description of the form, which would still hold the old values.
   */
  async finish(fields: readonly FormField[]): Promise<void> {
    const { document } = this;
    const { context, catalog } = document;
    const form = formOf(document);
    if (form && resolve(context, form.get(name("NeedAppearances"))) === PDFBool.True) {
      for (const field of fields) {
        if (field.kind === "text" || field.kind === "dropdown" || field.kind === "list") await this.redraw(field);
      }
    }
    form?.delete(name("NeedAppearances"));
    form?.delete(name("XFA"));
    catalog.delete(name("NeedsRendering"));
    // Rights that an app granted to the unchanged file make it refuse the new one.
    const rights = resolve(context, catalog.get(name("Perms")));
    if (rights instanceof PDFDict) for (const key of rights.keys()) if (/^UR/.test(nameText(key) ?? "")) rights.delete(key);
  }
}
