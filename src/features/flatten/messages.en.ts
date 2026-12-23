import type vi from "./messages.vi";

const messages = {
  "flatten.progress": "Processing page {page} of {total}",
  "flatten.error.nothing-chosen": "Choose to flatten form fields, notes or both.",
  "flatten.error.nothing-found": "This file has nothing of the chosen kind to flatten.",
  "flatten.error.xfa": "This form uses the XFA format, which this app does not support. Open it in Adobe Acrobat and print it to a regular PDF.",
  "flatten.error.damaged-page": "The content of page {page} could not be read, so the file cannot be flattened.",
  "flatten.warning.undrawn-notes": "Some notes on page {pages} store no drawing and were left as they are.",
  "flatten.warning.undrawn-fields": "Some form fields on page {pages} have characters that cannot be shown, so text may be missing. Please check them.",
  "flatten.warning.note-texts": "Text in note windows does not show on the page, so it was lost on page {pages}.",
  "flatten.warning.media": "Attached files, sounds and videos on page {pages} were left as they are.",
  "flatten.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
