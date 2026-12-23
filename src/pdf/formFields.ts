import { PDFArray, PDFDict, type PDFDocument, PDFName, PDFNumber, type PDFObject, PDFRef, PDFStream } from "@cantoo/pdf-lib";

import { decodeText } from "./bookmarks";
import { annotationsOf } from "./flattenAnnotations";
import { resolve } from "./pageResources";
import { decodeStream, nameText } from "./streams";

export type FieldKind = "text" | "checkbox" | "radio" | "dropdown" | "list" | "button" | "signature";
/** Text; whether a box is ticked; the chosen option, or null for none; the chosen lines of a list. */
export type FieldValue = string | boolean | null | readonly string[];

export interface FieldOption {
  /** What the file stores. */
  readonly value: string;
  /** What people see. */
  readonly label: string;
}

export interface FormWidget {
  readonly dict: PDFDict;
  /** Zero-based; null if no page shows it. */
  readonly pageIndex: number | null;
  /** Name of the state that ticks this box. Buttons only. */
  readonly onState?: string;
}

export interface FormField {
  /** With the names of its groups, separated by points. */
  readonly name: string;
  readonly kind: FieldKind;
  /** Usually one. Files that were merged can hold several fields of one name, which share a value. */
  readonly dicts: readonly PDFDict[];
  readonly widgets: readonly FormWidget[];
  readonly options: readonly FieldOption[];
  readonly flags: number;
  readonly maxLength?: number;
}

export const FIELD_FLAGS = {
  readOnly: 1, required: 1 << 1, multiline: 1 << 12, password: 1 << 13, noToggleToOff: 1 << 14, radio: 1 << 15, pushButton: 1 << 16,
  combo: 1 << 17, edit: 1 << 18, fileSelect: 1 << 20, multiSelect: 1 << 21, comb: 1 << 24, richText: 1 << 25,
} as const;

const name = (value: string) => PDFName.of(value);
const MAX_FIELDS = 50_000;
const MAX_DEPTH = 64;

export function formOf({ catalog, context }: PDFDocument): PDFDict | undefined {
  const form = resolve(context, catalog.get(name("AcroForm")));
  return form instanceof PDFDict ? form : undefined;
}

/** An entry of the field or, if it has none, of the groups above it. */
export function inherited(document: PDFDocument, field: PDFDict, key: string): PDFObject | undefined {
  let node: PDFObject | undefined = field;
  for (let depth = 0; node instanceof PDFDict && depth < MAX_DEPTH; depth += 1) {
    const value = resolve(document.context, node.get(name(key)));
    if (value) return value;
    node = resolve(document.context, node.get(name("Parent")));
  }
  return undefined;
}

/** Text of a string or of a stream, which long values use. */
export function textValue(document: PDFDocument, value: PDFObject | undefined): string | undefined {
  if (!(value instanceof PDFStream)) return decodeText(value);
  try {
    const { bytes } = decodeStream(document.context, value);
    const [first, second] = bytes;
    const encoding = first === 0xfe && second === 0xff ? "utf-16be" : first === 0xef && second === 0xbb ? "utf-8" : "windows-1252";
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return undefined;
  }
}

function kindOf(type: string | undefined, flags: number): FieldKind | undefined {
  const has = (flag: number) => (flags & flag) !== 0;
  if (type === "Tx") return "text";
  if (type === "Btn") return has(FIELD_FLAGS.pushButton) ? "button" : has(FIELD_FLAGS.radio) ? "radio" : "checkbox";
  if (type === "Ch") return has(FIELD_FLAGS.combo) ? "dropdown" : "list";
  return type === "Sig" ? "signature" : undefined;
}

function onStateOf({ context }: PDFDocument, widget: PDFDict): string | undefined {
  const states = resolve(context, widget.get(name("AP")));
  for (const key of ["N", "D"]) {
    const state = states instanceof PDFDict ? resolve(context, states.get(name(key))) : undefined;
    const found = state instanceof PDFDict ? state.keys().map((item) => nameText(item)).find((item) => item !== "Off") : undefined;
    if (found) return found;
  }
  const current = nameText(resolve(context, widget.get(name("AS"))));
  return current === "Off" ? undefined : current;
}

/** Reads all fields, including those that only a page mentions. Safe for damaged trees. */
export function readFields(document: PDFDocument): FormField[] {
  const { context } = document;
  const get = (value: PDFObject | undefined) => resolve(context, value);
  const listOf = (value: PDFObject | undefined) => {
    const list = get(value);
    return list instanceof PDFArray ? list.asArray().map(get).filter((item): item is PDFDict => item instanceof PDFDict) : [];
  };
  const pageOf = new Map<PDFDict, number>();
  document.getPages().forEach((page, index) => {
    for (const { dict, kind } of annotationsOf(page)) if (kind === "Widget" && !pageOf.has(dict)) pageOf.set(dict, index);
  });

  const roots = listOf(formOf(document)?.get(name("Fields")));
  for (const widget of pageOf.keys()) {
    let root = widget;
    for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
      const parent = get(root.get(name("Parent")));
      if (!(parent instanceof PDFDict)) break;
      root = parent;
    }
    roots.push(root);
  }

  const found = new Map<string, { kind: FieldKind; flags: number; dicts: PDFDict[]; widgets: FormWidget[] }>();
  const seen = new Set<PDFDict>();
  const visit = (dict: PDFDict, prefix: string, depth: number): void => {
    if (seen.has(dict) || depth > MAX_DEPTH || seen.size >= MAX_FIELDS) return;
    seen.add(dict);
    const own = decodeText(get(dict.get(name("T"))));
    const full = own === undefined ? prefix : prefix ? `${prefix}.${own}` : own;
    const kids = listOf(dict.get(name("Kids")));
    if (kids.some((kid) => kid.has(name("T")))) {
      kids.forEach((kid) => visit(kid, full, depth + 1));
      return;
    }
    const flagsValue = inherited(document, dict, "Ff");
    const flags = flagsValue instanceof PDFNumber ? flagsValue.asNumber() : 0;
    const kind = kindOf(nameText(inherited(document, dict, "FT")), flags);
    if (!kind || !full) return;
    kids.forEach((kid) => seen.add(kid));
    const isButton = kind === "checkbox" || kind === "radio";
    const widgets = (kids.length > 0 ? kids : [dict]).map((widget): FormWidget => ({
      dict: widget, pageIndex: pageOf.get(widget) ?? null, ...(isButton ? { onState: onStateOf(document, widget) } : {}),
    }));
    const existing = found.get(full);
    if (existing && existing.kind === kind) {
      existing.dicts.push(dict);
      existing.widgets.push(...widgets);
    } else if (!existing) found.set(full, { kind, flags, dicts: [dict], widgets });
  };
  roots.forEach((root) => visit(root, "", 0));

  return [...found].map(([fullName, field]) => {
    const maxLength = inherited(document, field.dicts[0], "MaxLen");
    return {
      name: fullName,
      ...field,
      options: optionsOf(document, field),
      ...(maxLength instanceof PDFNumber && maxLength.asNumber() > 0 ? { maxLength: maxLength.asNumber() } : {}),
    };
  });
}

function optionsOf(document: PDFDocument, { kind, dicts, widgets }: Pick<FormField, "kind" | "dicts" | "widgets">): FieldOption[] {
  const { context } = document;
  const list = inherited(document, dicts[0], "Opt");
  const items = list instanceof PDFArray ? list.asArray().map((item) => resolve(context, item)) : [];
  if (kind === "dropdown" || kind === "list") {
    return items.flatMap((item) => {
      const pair = item instanceof PDFArray ? item.asArray().map((part) => decodeText(resolve(context, part))) : [decodeText(item)];
      const value = pair[0];
      return value === undefined ? [] : [{ value, label: pair[1] ?? value }];
    });
  }
  if (kind !== "radio" && kind !== "checkbox") return [];
  const options = new Map<string, string>();
  widgets.forEach(({ onState }, index) => {
    if (onState && !options.has(onState)) options.set(onState, decodeText(items[index]) ?? onState);
  });
  return [...options].map(([value, label]) => ({ value, label }));
}

/** A box that stands for yes or no, rather than one of several boxes that exclude each other. */
export const isSingleBox = ({ kind, options }: FormField): boolean => kind === "checkbox" && options.length <= 1;

/** The current value (V) or the one that a reset restores (DV). */
export function readValue(document: PDFDocument, field: FormField, key: "V" | "DV" = "V"): FieldValue {
  const { context } = document;
  const value = inherited(document, field.dicts[0], key);
  if (field.kind === "checkbox" || field.kind === "radio") {
    let state = nameText(value) ?? decodeText(value);
    // Some writers only mark the box.
    if (state === undefined && key === "V") {
      state = field.widgets.map(({ dict }) => nameText(resolve(context, dict.get(name("AS"))))).find((item) => item && item !== "Off");
    }
    const isOn = state !== undefined && state !== "Off" && state !== "";
    return isSingleBox(field) ? isOn : isOn ? (state as string) : null;
  }
  if (field.kind === "list") {
    const items = value instanceof PDFArray ? value.asArray().map((item) => resolve(context, item)) : [value];
    return items.flatMap((item) => textValue(document, item) ?? []);
  }
  return textValue(document, value) ?? "";
}

export interface FormTraits {
  /** The form is described a second time in a format that few apps read. */
  readonly hasXfa: boolean;
  /** Names of fields whose value a script of the form calculates. */
  readonly calculated: readonly string[];
  /** Names of fields with other scripts, such as for formats. */
  readonly scripted: readonly string[];
}

export function readTraits(document: PDFDocument, fields: readonly FormField[]): FormTraits {
  const { context } = document;
  const form = formOf(document);
  const order = resolve(context, form?.get(name("CO")));
  const ordered = new Set(order instanceof PDFArray ? order.asArray().map((item) => resolve(context, item)) : []);
  const actionsOf = ({ dicts, widgets }: FormField) =>
    [...dicts, ...widgets.map(({ dict }) => dict)].flatMap((dict) => {
      const actions = resolve(context, dict.get(name("AA")));
      return actions instanceof PDFDict ? actions.keys().map((key) => nameText(key)) : [];
    });
  const calculated = fields.filter((field) => field.dicts.some((dict) => ordered.has(dict)) || actionsOf(field).includes("C"));
  const scripted = fields.filter((field) => !calculated.includes(field) && actionsOf(field).some((key) => key === "F" || key === "K" || key === "V"));
  return {
    hasXfa: Boolean(resolve(context, form?.get(name("XFA")))),
    calculated: calculated.map((field) => field.name),
    scripted: scripted.map((field) => field.name),
  };
}

/** The object number of a dictionary, registering it if it has none. */
export function refOf({ context }: PDFDocument, dict: PDFDict): PDFRef {
  return context.getObjectRef(dict) ?? context.register(dict);
}
