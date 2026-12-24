import type vi from "./messages.vi";

const messages = {
  "powerpoint-to-pdf.submit": "Convert to PDF",
  "powerpoint-to-pdf.done": "Converted to PDF",
  "powerpoint-to-pdf.limit-static": "Animations, sound and video are not part of a PDF.",
  "powerpoint-to-pdf.limit-layout": "The layout can differ from PowerPoint, and fonts that are not available are replaced by similar ones. Check the result, above all charts and drawings.",
  "powerpoint-to-pdf.limit-macros": "Files with macros or embedded objects are not accepted.",
  "powerpoint-to-pdf.external": "{count, plural, one {# linked picture, file or data source was} other {# linked pictures, files or data sources were}} not loaded and may be missing from the PDF.",
  "powerpoint-to-pdf.mismatch": "The file has a password or is not a PPTX file. Remove the password in the app that made it, then try again.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
