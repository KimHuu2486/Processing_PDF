import { PDFArray, PDFDict, type PDFDocument, PDFHexString, PDFName, PDFNumber, type PDFObject, type PDFRef, PDFString } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { drawBox, drawValue, FieldFont } from "../../pdf/fieldAppearance";
import { FieldWriter, parseValue } from "../../pdf/fillFields";
import { FIELD_FLAGS, formOf, readFields, readTraits } from "../../pdf/formFields";
import { displayedToPage, frameOf } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { pruneObjects } from "../../pdf/pruneObjects";
import { isSigned } from "../../pdf/signatures";
import { preloadTextFont } from "../../pdf/textFont";
import { invalidInput, validatePageIndices } from "../../pdf/validation";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { createFormOperation, type FieldPlace, message, type NewField, optionsOf, placesOf } from "./operation";

preloadTextFont();

const name = (value: string) => PDFName.of(value);
const PRINT = 4;
const TOLERANCE = 0.5;
/** Every app knows this font, so it can show what people type later. */
const FONT = "Helv";
const TYPES = { text: "Tx", checkbox: "Btn", radio: "Btn", dropdown: "Ch", list: "Ch", signature: "Sig" } as const;

function ownForm(document: PDFDocument): { form: PDFDict; fields: PDFArray } {
  const { context, catalog } = document;
  let form = formOf(document);
  if (!form) {
    form = context.obj({});
    catalog.set(name("AcroForm"), context.register(form));
  }
  const entry = (parent: PDFDict, key: string) => {
    const existing = resolve(context, parent.get(name(key)));
    if (existing instanceof PDFDict) return existing;
    const created = context.obj({});
    parent.set(name(key), created);
    return created;
  };
  const fonts = entry(entry(form, "DR"), "Font");
  if (!fonts.has(name(FONT))) {
    fonts.set(name(FONT), context.register(context.obj({ Type: "Font", Subtype: "Type1", BaseFont: "Helvetica", Encoding: "WinAnsiEncoding" })));
  }
  if (!form.has(name("DA"))) form.set(name("DA"), PDFString.of(`/${FONT} 0 Tf 0 g`));
  const list = resolve(context, form.get(name("Fields")));
  const fields = list instanceof PDFArray ? list : context.obj([]);
  form.set(name("Fields"), fields);
  return { form, fields };
}

function flagsOf(field: NewField): number {
  const flags = FIELD_FLAGS;
  let result = field.isRequired ? flags.required : 0;
  if (field.type === "text" && field.isMultiline) result |= flags.multiline;
  if (field.type === "radio") result |= flags.radio | flags.noToggleToOff;
  if (field.type === "dropdown") result |= flags.combo | (field.allowsOther ? flags.edit : 0);
  if (field.type === "list" && field.allowsSeveral) result |= flags.multiSelect;
  return result;
}

/** Adds the box of a field to its page, upright as the page is displayed. */
function addWidget(document: PDFDocument, place: FieldPlace, entries: PDFDict): PDFRef {
  const { context } = document;
  const page = document.getPage(place.pageIndex);
  const { x, y, width, height } = displayedToPage(page, place);
  const values: Record<string, PDFObject> = {
    Type: name("Annot"),
    Subtype: name("Widget"),
    Rect: context.obj([x, y, x + width, y + height]),
    F: PDFNumber.of(PRINT),
    P: page.ref,
    MK: context.obj({ R: frameOf(page).rotation, BC: [0.45], BG: [1] }),
    BS: context.obj({ W: 1, S: "S" }),
  };
  for (const [key, value] of Object.entries(values)) entries.set(name(key), value);
  const ref = context.register(entries);
  page.node.addAnnot(ref);
  return ref;
}

function addField(document: PDFDocument, field: NewField): PDFRef {
  const { context } = document;
  const text = (value: string) => PDFHexString.fromText(value.trim().normalize("NFC"));
  const dict = context.obj({ FT: TYPES[field.type], Ff: flagsOf(field) });
  dict.set(name("T"), text(field.name));
  dict.set(name("TU"), text(field.label?.trim() || field.name));
  const options = optionsOf(field);
  if (options.length > 0) dict.set(name("Opt"), context.obj(options.map(text)));
  if (field.type === "text" && field.maxLength) dict.set(name("MaxLen"), PDFNumber.of(field.maxLength));
  if (field.type === "text" || field.type === "dropdown" || field.type === "list") {
    dict.set(name("DA"), PDFString.of(`/${FONT} ${field.fontSize ?? (field.type === "list" ? 12 : 0)} Tf 0 g`));
  }
  if (field.type !== "radio") {
    const ref = addWidget(document, field.place, dict);
    if (field.type === "checkbox") drawBox(document, "checkbox", dict, "Yes");
    return ref;
  }
  const parent = context.register(dict);
  const kids = field.choices.map(({ place }, index) => {
    const widget = context.obj({ Parent: parent, AS: "Off" });
    const ref = addWidget(document, place, widget);
    drawBox(document, "radio", widget, String(index));
    return ref;
  });
  dict.set(name("Kids"), context.obj(kids));
  return parent;
}

export default defineOperation(createFormOperation, async ({ file, fields, outputName }, context) => {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  const existing = readFields(document);
  const { hasXfa } = readTraits(document, existing);
  if (hasXfa && existing.length === 0) throw invalidInput(message("create-form.error.xfa"));
  // A group of fields has a name as well, which must not be taken.
  const taken = new Set(existing.flatMap((field) => field.name.split(".").map((_, index, parts) => parts.slice(0, index + 1).join("."))));
  const nameOf = (field: NewField) => field.name.trim().normalize("NFC");
  for (const field of fields) {
    if (taken.has(nameOf(field))) throw invalidInput(message("create-form.error.duplicate", { name: nameOf(field) }));
    const places = placesOf(field);
    validatePageIndices(places.map(({ pageIndex }) => pageIndex), document.getPageCount());
    for (const { pageIndex, x, y, width, height } of places) {
      const page = document.getPage(pageIndex);
      const frame = frameOf(page);
      const box = displayedToPage(page, { x, y, width, height });
      const isInside = box.x >= frame.box.x - TOLERANCE && box.y >= frame.box.y - TOLERANCE &&
        box.x + box.width <= frame.box.x + frame.box.width + TOLERANCE && box.y + box.height <= frame.box.y + frame.box.height + TOLERANCE;
      if (!isInside) throw invalidInput(message("create-form.error.area", { name: nameOf(field) }));
    }
  }

  const signed = isSigned(document);
  const form = ownForm(document);
  for (const field of fields) form.fields.push(addField(document, field));

  const created = new Map(readFields(document).map((field) => [field.name, field]));
  const writer = new FieldWriter(document);
  for (const field of fields) {
    context.signal.throwIfAborted();
    const target = created.get(nameOf(field))!;
    if (field.type === "signature") {
      await drawValue(document, target, "", new FieldFont(document));
      continue;
    }
    const initial = field.value ?? (field.type === "checkbox" ? false : field.type === "list" ? [] : "");
    const parsed = parseValue(target, typeof initial === "string" ? initial.trim() : initial);
    if ("problem" in parsed || (await writer.missingCharacters(parsed.value))) throw invalidInput(message("create-form.error.value", { name: nameOf(field) }));
    await writer.write(target, parsed.value);
    // Resetting the form brings the initial value back.
    const value = target.dicts[0].get(name("V"));
    if (value) target.dicts[0].set(name("DV"), value);
  }
  await writer.finish([...created.values()]);
  await pruneObjects(document);

  const warnings: Message[] = [];
  if (fields.some(({ type }) => type === "signature")) warnings.push(message("create-form.warning.signature-field"));
  if (hasXfa) warnings.push(message("create-form.warning.xfa"));
  if (signed) warnings.push(message("create-form.warning.signature"));
  return { files: (await savePdf(document, outputName, context)).files, warnings };
});
