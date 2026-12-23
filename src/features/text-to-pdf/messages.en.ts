import type vi from "./messages.vi";

const messages = {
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
