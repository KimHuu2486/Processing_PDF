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
  "organize.error.too-many-blank": "No more than {max} blank pages can be inserted.",
  "organize.insert": "Insert",
  "organize.insert-title": "Insert blank pages",
  "organize.insert-count": "Blank pages",
  "organize.insert-after": "Insert after page",
  "organize.insert-help": "Enter 0 for the start of the file. Blank pages have the size of the page in front.",
  "organize.insert-confirm": "Insert blank pages",
  "organize.inserted": "{count, plural, one {# blank page} other {# blank pages}} inserted.",
  "organize.blank": "blank",
  "organize.reverse": "Reverse the order",
  "organize.reversed": "The page order is reversed.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
