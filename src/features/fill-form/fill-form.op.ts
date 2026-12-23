import { FieldWriter, parseValue } from "../../pdf/fillFields";
import type { FieldValue, FormField } from "../../pdf/formFields";
import { invalidInput } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { openForm, saveForm } from "./form";
import { fillFormOperation, listNames, message } from "./operation";

export default defineOperation(fillFormOperation, async ({ file, values, outputName }, context) => {
  const form = await openForm(file, context);
  const byName = new Map(form.fields.map((field) => [field.name, field]));
  const unknown = Object.keys(values).filter((name) => !byName.has(name));
  if (unknown.length > 0) throw invalidInput(message("fill-form.error.unknown-field", { fields: listNames(unknown) }));
  const writer = new FieldWriter(form.document);
  const parsed = new Map<FormField, FieldValue>();
  for (const [name, input] of Object.entries(values)) {
    const field = byName.get(name)!;
    const result = parseValue(field, input);
    const problem = "problem" in result ? result.problem : (await writer.missingCharacters(result.value)) ? "characters" : undefined;
    if (problem) throw invalidInput(message(`fill-form.error.${problem}`, { fields: listNames([name]) }));
    if ("value" in result) parsed.set(field, result.value);
  }
  return saveForm(form, parsed, outputName, context, [], writer);
});
