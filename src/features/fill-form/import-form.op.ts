import { FieldWriter, parseValue } from "../../pdf/fillFields";
import { FORM_DATA_LIMITS, FormDataError, parseFormData } from "../../pdf/formData";
import type { FieldValue, FormField } from "../../pdf/formFields";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import type { Message } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { openForm, saveForm } from "./form";
import { importFormOperation, listNames, message } from "./operation";

async function readData({ blob }: InputFile) {
  const tooLarge = () => invalidInput(message("fill-form.error.data-size", { size: FORM_DATA_LIMITS.bytes / 1024 / 1024, count: FORM_DATA_LIMITS.fields }));
  if (blob.size > FORM_DATA_LIMITS.bytes) throw tooLarge();
  try {
    return parseFormData(new Uint8Array(await blob.arrayBuffer()));
  } catch (error) {
    if (!(error instanceof FormDataError)) throw error;
    throw error.reason === "too-large" ? tooLarge() : invalidInput(message("fill-form.error.data-format"));
  }
}

export default defineOperation(importFormOperation, async ({ file, data, outputName }, context) => {
  const values = await readData(data);
  const form = await openForm(file, context);
  const byName = new Map(form.fields.map((field) => [field.name, field]));
  const writer = new FieldWriter(form.document);
  const parsed = new Map<FormField, FieldValue>();
  const [unknown, skipped]: string[][] = [[], []];
  for (const [name, input] of values) {
    const field = byName.get(name);
    if (!field) {
      unknown.push(name);
      continue;
    }
    // A CSV cell holds the lines of a list below each other.
    const result = parseValue(field, field.kind === "list" && typeof input === "string" ? input.split(/\r?\n/) : input);
    if ("problem" in result || (await writer.missingCharacters(result.value))) skipped.push(name);
    else parsed.set(field, result.value);
  }
  if (parsed.size === 0) throw invalidInput(message("fill-form.error.no-match"));
  const warnings: Message[] = [];
  if (unknown.length > 0) warnings.push(message("fill-form.warning.unknown-fields", { fields: listNames(unknown) }));
  if (skipped.length > 0) warnings.push(message("fill-form.warning.skipped", { fields: listNames(skipped) }));
  return saveForm(form, parsed, outputName, context, warnings, writer);
});
