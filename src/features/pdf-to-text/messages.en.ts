import type vi from "./messages.vi";

const messages = {
  "pdf-to-text.progress": "Extracting text from page {page} of {total}",
  "pdf-to-text.no-text": "This file has no text to extract. It may be a scan.",
  "pdf-to-text.pages-without-text": "Page {pages} has no text to extract. It may be blank or a scan.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
