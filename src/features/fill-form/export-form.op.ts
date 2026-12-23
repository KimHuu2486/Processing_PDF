import { type DataValue, writeFormData } from "../../pdf/formData";
import { FIELD_FLAGS, type FieldValue, type FormField, readValue } from "../../pdf/formFields";
import { suffixedFileName } from "../../pdf/naming";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { openForm } from "./form";
import { exportFormOperation, listNames, message } from "./operation";

const MIME_TYPES = { json: "application/json", xfdf: "application/vnd.adobe.xfdf", csv: "text/csv" } as const;

/** Boxes that exclude each other are often stored as numbers. Their names say more, if they are clear. */
function exportedValue({ kind, options }: FormField, value: FieldValue): FieldValue {
  if (kind !== "radio" && kind !== "checkbox") return value;
  const label = options.find((option) => option.value === value)?.label;
  const isClear = label && options.filter((option) => option.value === label || option.label === label).every((option) => option.value === value);
  return isClear ? label : value;
}

export default defineOperation(exportFormOperation, async ({ file, format }, context) => {
  const { document, fields } = await openForm(file, context);
  const data = new Map<string, DataValue>();
  const passwords: string[] = [];
  for (const field of fields) {
    if (field.kind === "button" || field.kind === "signature") continue;
    if (field.kind === "text" && (field.flags & FIELD_FLAGS.password) !== 0) {
      passwords.push(field.name);
      continue;
    }
    const value = readValue(document, field);
    // Other apps expect the name of the state.
    data.set(field.name, format === "xfdf" && value === true ? (field.options[0]?.value ?? "Yes") : exportedValue(field, value));
  }
  const warnings: Message[] = passwords.length > 0 ? [message("fill-form.warning.passwords", { fields: listNames(passwords) })] : [];
  const mimeType = MIME_TYPES[format];
  const blob = new Blob([writeFormData(data, format)], { type: mimeType });
  return { files: [{ name: suffixedFileName(file.name, "_form", `.${format}`), mimeType, blob }], warnings };
});
