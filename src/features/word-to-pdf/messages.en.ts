import type vi from "./messages.vi";

const messages = {
  "word-to-pdf.submit": "Convert to PDF",
  "word-to-pdf.done": "Converted to PDF",
  "word-to-pdf.limit-layout": "The layout can differ from Word, and fonts that are not available are replaced by similar ones. Check the result, above all charts and drawings.",
  "word-to-pdf.limit-macros": "Files with macros or embedded objects are not accepted.",
  "word-to-pdf.external": "{count, plural, one {# linked picture, file or data source was} other {# linked pictures, files or data sources were}} not loaded and may be missing from the PDF.",
  "word-to-pdf.fields": "{count, plural, one {# field that updates itself keeps} other {# fields that update themselves keep}} the text saved in the file.",
  "word-to-pdf.mismatch": "The file has a password or is not a DOCX file. Remove the password in the app that made it, then try again.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
