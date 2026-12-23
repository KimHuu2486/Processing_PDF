import type vi from "./messages.vi";

const messages = {
  "fill-form.progress": "Filling field {current} of {total}",
  "fill-form.error.no-fields": "This file has no form fields.",
  "fill-form.error.xfa": "This form uses the XFA format, which this app does not support. Open it in Adobe Acrobat and print it to a regular PDF.",
  "fill-form.error.unknown-field": "The file has no form field {fields}.",
  "fill-form.error.no-values": "Enter at least one value.",
  "fill-form.error.unsupported": "Field {fields} cannot be filled: it is a button, a signature, a password or a file picker.",
  "fill-form.error.read-only": "Field {fields} is read-only and cannot be filled.",
  "fill-form.error.choice": "The value of field {fields} is not one of its choices.",
  "fill-form.error.too-long": "The content of field {fields} is longer than the field allows.",
  "fill-form.error.characters": "Field {fields} has characters that cannot be shown, such as emoji. Remove them.",
  "fill-form.error.data-format": "The data file could not be read. Use a JSON, XFDF or CSV file exported from a form.",
  "fill-form.error.data-size": "The data file is too large. The limit is {size} MB and {count} fields.",
  "fill-form.error.no-match": "No value in the data file can be used for this form. Check the names of the fields.",
  "fill-form.error.format": "Choose JSON, XFDF or CSV.",
  "fill-form.warning.unknown-fields": "The form does not have these fields, so they were skipped: {fields}.",
  "fill-form.warning.skipped": "Fields whose value does not fit or that cannot be filled were skipped: {fields}.",
  "fill-form.warning.calculated": "Calculated fields were not recalculated: {fields}. Check them and fill them in yourself if needed.",
  "fill-form.warning.scripts": "Automatic checks and formats were not run for these fields: {fields}.",
  "fill-form.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
  "fill-form.warning.xfa": "The XFA part of the form was removed so that every app shows the same values.",
  "fill-form.warning.passwords": "The content of password fields was not exported: {fields}.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
