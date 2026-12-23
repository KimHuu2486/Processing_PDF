import { decodeText } from "../../pdf/bookmarks";
import { loadPdf } from "../../pdf/document";
import { FIELD_FLAGS, inherited, isSingleBox, readFields, readTraits, readValue } from "../../pdf/formFields";
import { jsonOutput } from "../../pdf/jsonOutput";
import { isSigned } from "../../pdf/signatures";
import { defineOperation } from "../../platform/operation";
import { type FormReport, readFormOperation } from "./operation";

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
      };
    }),
  };
  return jsonOutput(file.name, "_form", report);
});
