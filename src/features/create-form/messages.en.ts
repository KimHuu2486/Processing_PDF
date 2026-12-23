import type vi from "./messages.vi";

const messages = {
  "create-form.error.no-fields": "Add at least one form field.",
  "create-form.error.name": "Name every form field. A name has at most {max} characters and no periods.",
  "create-form.error.duplicate": "The field name {name} is already in use. Choose another one.",
  "create-form.error.area": "Field {name} is too small or lies outside the page.",
  "create-form.error.options": "Field {name} needs different choices that are not empty, at least {min}.",
  "create-form.error.settings": "The text size or length limit of field {name} is not valid.",
  "create-form.error.value": "The initial value of field {name} does not suit the field, is too long or has characters that cannot be shown.",
  "create-form.error.xfa": "This form uses the XFA format, which this app does not support. Open it in Adobe Acrobat and print it to a regular PDF.",
  "create-form.warning.signature-field": "A signature field is only an empty place for signing digitally in another app. This tool does not create signatures.",
  "create-form.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
  "create-form.warning.xfa": "The XFA part of the existing form was removed so that every app shows the same fields.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
