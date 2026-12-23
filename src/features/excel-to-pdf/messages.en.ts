import type vi from "./messages.vi";

const messages = {
  "excel-to-pdf.submit": "Convert to PDF",
  "excel-to-pdf.done": "Converted to PDF",
  "excel-to-pdf.limit-pages": "Wide sheets are divided over several pages.",
  "excel-to-pdf.limit-layout": "The layout can differ from Excel, and fonts that are not available are replaced by similar ones. Check the result, above all charts and drawings.",
  "excel-to-pdf.limit-macros": "Files with macros or embedded objects are not accepted.",
  "excel-to-pdf.fit": "Fit to one page width",
  "excel-to-pdf.fit-help": "Prints all columns of a sheet on one page. Text may get smaller.",
  "excel-to-pdf.external": "{count, plural, one {# linked picture, file or data source was} other {# linked pictures, files or data sources were}} not loaded and may be missing from the PDF.",
  "excel-to-pdf.formulas": "{count, plural, one {# formula that loads outside data keeps} other {# formulas that load outside data keep}} the value saved in the file.",
  "excel-to-pdf.mismatch": "The file has a password or is not a XLSX file. Remove the password in the app that made it, then try again.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
