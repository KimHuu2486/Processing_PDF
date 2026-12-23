import { type FieldValue, type FormField, readValue } from "../../pdf/formFields";
import { invalidInput } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { openForm, saveForm } from "./form";
import { listNames, message, resetFormOperation } from "./operation";

export default defineOperation(resetFormOperation, async ({ file, names, outputName }, context) => {
  const form = await openForm(file, context);
  const known = new Set(form.fields.map(({ name }) => name));
  const unknown = (names ?? []).filter((name) => !known.has(name));
  if (unknown.length > 0) throw invalidInput(message("fill-form.error.unknown-field", { fields: listNames(unknown) }));
  const values = new Map<FormField, FieldValue>();
  for (const field of form.fields) {
    if (field.kind === "button" || field.kind === "signature" || (names && !names.includes(field.name))) continue;
    values.set(field, readValue(form.document, field, "DV"));
  }
  return saveForm(form, values, outputName, context, []);
});
