import type vi from "./messages.vi";

const messages = {
  "text-to-pdf.submit": "Create PDF",
  "text-to-pdf.done": "PDF created",
  "text-to-pdf.types": "TXT or Markdown files",
  "text-to-pdf.from": "Text source",
  "text-to-pdf.from.file": "From a file",
  "text-to-pdf.from.typed": "Paste or type",
  "text-to-pdf.typed": "Text",
  "text-to-pdf.typed-name": "Text",
  "text-to-pdf.type-first": "Paste or type some text first.",
  "text-to-pdf.format": "Kind of text",
  "text-to-pdf.format.auto": "By file name",
  "text-to-pdf.format.txt": "Plain text",
  "text-to-pdf.format.md": "Markdown",
  "text-to-pdf.help.txt": "Every line is kept as it is. Long lines wrap.",
  "text-to-pdf.help.auto": "Files ending in .md use Markdown, others are plain text.",
  "text-to-pdf.help.md": "Headings, lists, tables and links are formatted. Images are left out.",
  "text-to-pdf.page-size": "Paper size",
  "text-to-pdf.page-size.a4": "A4",
  "text-to-pdf.page-size.letter": "Letter",
  "text-to-pdf.font-size": "Font size",
  "text-to-pdf.font-size-check": "Check the font size under More options.",
  "text-to-pdf.progress": "Writing page {page}",
  "text-to-pdf.empty": "The file has no text. Choose another file.",
  "text-to-pdf.not-text": "This is not a text file. Choose a TXT or Markdown file.",
  "text-to-pdf.encoding-guessed":
    "The file is not in Unicode, so some letters may be wrong. If they are, save the file as UTF-8 and try again.",
  "text-to-pdf.missing-characters": "The font does not have these characters, so they do not show correctly: {characters}",
  "text-to-pdf.images-skipped": "Images were left out. Their descriptions were kept.",
  "text-to-pdf.html-skipped": "HTML tags in the file were left out.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
