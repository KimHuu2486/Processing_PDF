import type vi from "./messages.vi";

const messages = {
  "pdf-to-html.submit": "Convert to HTML",
  "pdf-to-html.done": "Converted to HTML",
  "pdf-to-html.limit-lost": "Fonts are replaced and drawings are lost.",
  "pdf-to-html.limit-fixed": "Pages keep their paper size and do not adapt to small screens.",
  "pdf-to-html.without-text": "Page {pages}: no text. A scanned page only has its picture.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
