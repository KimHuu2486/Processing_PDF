import type vi from "./messages.vi";

const messages = {
  "split.notice": "Page numbers start at 1. The first and last page are both included.",
  "split.drop-title": "Choose a PDF file",
  "split.start": "First page",
  "split.end": "Last page",
  "split.submit": "Extract page range",
  "split.progress": "Extracting page {page}/{end}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
