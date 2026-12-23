import type vi from "./messages.vi";

const messages = {
  "organize.restore": "Restore all pages",
  "organize.move": "Move",
  "organize.rotate": "Rotate",
  "organize.delete": "Delete",
  "organize.deleted": "{count, plural, one {# page} other {# pages}} deleted.",
  "organize.submit": "Save PDF",
  "organize.done": "PDF with {count, plural, one {# page} other {# pages}} is ready",
  "organize.progress": "Organizing page {current}/{total}",
  "organize.error.last-page": "Keep at least one page.",
  "organize.insert-progress": "Inserting blank page {current} of {total}",
  "organize.reverse-progress": "Reversing page {current} of {total}",
  "organize.error.insert": "Choose where to insert blank pages and how many, from 1 to 1000.",
  "organize.error.paper-size": "Each side of the paper must be 3 to 14400 pt.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
