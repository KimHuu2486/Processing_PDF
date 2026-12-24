import type vi from "./messages.vi";

const messages = {
  "flatten.what": "What to flatten",
  "flatten.both": "Fields and notes",
  "flatten.fields": "Fields only",
  "flatten.annotations": "Notes only",
  "flatten.note": "Fields and notes can no longer be filled in or changed in the new file. Keep the original.",
  "flatten.submit": "Flatten PDF",
  "flatten.done": "Content flattened",

  "flatten.progress": "Processing page {page} of {total}",
  "flatten.error.nothing-chosen": "Choose fields, notes or both.",
  "flatten.error.nothing-found": "This file has no fields or notes of the chosen kind.",
  "flatten.error.xfa": "This kind of form only opens in Adobe Acrobat. Open the file there and print it to a regular PDF.",
  "flatten.error.damaged-page": "The content of page {page} could not be read, so the file cannot be flattened.",
  "flatten.warning.undrawn-notes": "Some notes on page {pages} store no drawing and were left as they are.",
  "flatten.warning.undrawn-fields": "Some form fields on page {pages} have characters that cannot be shown, so text may be missing. Please check them.",
  "flatten.warning.note-texts": "Text in note windows does not show on the page, so it was lost on page {pages}.",
  "flatten.warning.media": "Attached files, sounds and videos on page {pages} were left as they are.",
  "flatten.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
