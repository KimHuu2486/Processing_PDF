import type { PDFDocument } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { FieldWriter } from "../../pdf/fillFields";
import { type FieldValue, type FormField, type FormTraits, readFields, readTraits } from "../../pdf/formFields";
import { pruneObjects } from "../../pdf/pruneObjects";
import { isSigned } from "../../pdf/signatures";
import { preloadTextFont } from "../../pdf/textFont";
import { invalidInput } from "../../pdf/validation";
import type { InputFile, JobOutput, OperationContext } from "../../platform/job";
import type { Message } from "../../platform/messages";
import { listNames, message } from "./operation";

preloadTextFont();

export interface OpenForm {
  readonly document: PDFDocument;
  readonly fields: readonly FormField[];
  readonly traits: FormTraits;
}

export async function openForm(file: InputFile, context: OperationContext): Promise<OpenForm> {
  context.progress({ phase: "loading", fraction: null });
  const document = await loadPdf(file);
  const fields = readFields(document);
  const traits = readTraits(document, fields);
  if (fields.length === 0) throw invalidInput(message(traits.hasXfa ? "fill-form.error.xfa" : "fill-form.error.no-fields"));
  return { document, fields, traits };
}

export async function saveForm(
  { document, fields, traits }: OpenForm,
  values: ReadonlyMap<FormField, FieldValue>,
  outputName: string,
  context: OperationContext,
  warnings: Message[],
  writer = new FieldWriter(document),
): Promise<JobOutput> {
  let current = 0;
  for (const [field, value] of values) {
    context.signal.throwIfAborted();
    await writer.write(field, value);
    current += 1;
    context.progress({ phase: "processing", fraction: current / values.size, message: message("fill-form.progress", { current, total: values.size }) });
  }
  await writer.finish(fields);
  const written = new Set([...values.keys()].map(({ name }) => name));
  const calculated = traits.calculated.filter((name) => !written.has(name));
  const scripted = traits.scripted.filter((name) => written.has(name));
  if (calculated.length > 0) warnings.push(message("fill-form.warning.calculated", { fields: listNames(calculated) }));
  if (scripted.length > 0) warnings.push(message("fill-form.warning.scripts", { fields: listNames(scripted) }));
  if (traits.hasXfa) warnings.push(message("fill-form.warning.xfa"));
  if (isSigned(document)) warnings.push(message("fill-form.warning.signature"));
  await pruneObjects(document);
  return { files: (await savePdf(document, outputName, context)).files, warnings };
}
