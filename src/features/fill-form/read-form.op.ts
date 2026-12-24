import { PDFArray, type PDFDocument, PDFName, PDFNumber } from "@cantoo/pdf-lib";

import { decodeText } from "../../pdf/bookmarks";
import { loadPdf } from "../../pdf/document";
import { isHidden } from "../../pdf/flattenAnnotations";
import { FIELD_FLAGS, type FormField, inherited, isSingleBox, readFields, readTraits, readValue } from "../../pdf/formFields";
import { jsonOutput } from "../../pdf/jsonOutput";
import { pageToDisplayed } from "../../pdf/pageFrame";
import { resolve } from "../../pdf/pageResources";
import { isSigned } from "../../pdf/signatures";
import { defineOperation } from "../../platform/operation";
import { type FormReport, readFormOperation, type ReportedPlace } from "./operation";

function placesOf(document: PDFDocument, { widgets, options }: FormField): ReportedPlace[] {
  return widgets.flatMap(({ dict, pageIndex, onState }) => {
    const rect = resolve(document.context, dict.get(PDFName.of("Rect")));
    if (pageIndex === null || !(rect instanceof PDFArray)) return [];
    const page = document.getPage(pageIndex);
    const sides = rect.asArray().map((side) => resolve(document.context, side)).map((side) => (side instanceof PDFNumber ? side.asNumber() : NaN));
    if (isHidden(page, { dict }) || sides.length !== 4 || !sides.every(Number.isFinite)) return [];
    const [x1, y1, x2, y2] = sides;
    const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    if (box.width === 0 || box.height === 0) return [];
    return [{ pageIndex, ...pageToDisplayed(page, box), ...(onState && options.length > 1 ? { option: onState } : {}) }];
  });
}

export default defineOperation(readFormOperation, async ({ file }) => {
  const document = await loadPdf(file);
  const fields = readFields(document);
  const { hasXfa, calculated } = readTraits(document, fields);
  const calculatedNames = new Set(calculated);
  const report: FormReport = {
    status: fields.length > 0 ? "form" : hasXfa ? "unsupported" : "none",
    hasXfa,
    isSigned: isSigned(document),
    fields: fields.map((field) => {
      const { name, kind, flags, options, maxLength, widgets, dicts } = field;
      const has = (flag: number) => (flags & flag) !== 0;
      const isSecret = kind === "text" && has(FIELD_FLAGS.password);
      const label = decodeText(inherited(document, dicts[0], "TU"));
      const isFillable = kind !== "button" && kind !== "signature" && !(kind === "text" && has(FIELD_FLAGS.password | FIELD_FLAGS.fileSelect));
      return {
        name,
        ...(label ? { label } : {}),
        kind,
        value: isSecret || kind === "button" || kind === "signature" ? null : readValue(document, field),
        options: isSingleBox(field) ? [] : options,
        canFill: isFillable && !has(FIELD_FLAGS.readOnly),
        isRequired: has(FIELD_FLAGS.required),
        isMultiline: kind === "text" && has(FIELD_FLAGS.multiline),
        allowsSeveral: kind === "list" && has(FIELD_FLAGS.multiSelect),
        allowsOther: kind === "dropdown" && has(FIELD_FLAGS.edit),
        ...(maxLength ? { maxLength } : {}),
        isCalculated: calculatedNames.has(name),
        pages: [...new Set(widgets.flatMap(({ pageIndex }) => (pageIndex === null ? [] : [pageIndex])))].sort((a, b) => a - b),
        places: placesOf(document, field),
      };
    }),
  };
  return jsonOutput(file.name, "_form", report);
});
