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
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
