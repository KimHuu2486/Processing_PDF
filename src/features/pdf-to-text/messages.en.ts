import type vi from "./messages.vi";

const messages = {
  "pdf-to-text.submit": "Get text",
  "pdf-to-text.done": "Text extracted",
  "pdf-to-text.help": "Only the text is saved. Images, tables and layout are not kept, and text in scans cannot be read.",
  "pdf-to-text.separator": "Between pages",
  "pdf-to-text.separator.blank-line": "A blank line",
  "pdf-to-text.separator.rule": "The page number, such as --- 3 ---",
  "pdf-to-text.separator.form-feed": "A page break character",
  "pdf-to-text.result": "Extracted text",
  "pdf-to-text.cut": "Only the first {count} characters are shown. The download and the copy have all of them.",
  "pdf-to-text.copy": "Copy all",
  "pdf-to-text.copied": "Copied",
  "pdf-to-text.copy-failed": "The browser did not allow copying. Download the file instead.",
  "pdf-to-text.progress": "Extracting text from page {page} of {total}",
  "pdf-to-text.no-text": "This file has no text to extract. It may be a scan.",
  "pdf-to-text.pages-without-text": "Page {pages} has no text to extract. It may be blank or a scan.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
