import type vi from "./messages.vi";

const messages = {
  "pdf-to-word.submit": "Convert to Word",
  "pdf-to-word.done": "Converted to Word",
  "pdf-to-word.limit-approximate": "The result is an editable approximation, not a copy. Positions, columns and fonts will change.",
  "pdf-to-word.limit-lost": "Drawings, links, notes, form fields, turned text and tables without lines are lost.",
  "pdf-to-word.limit-scans": "Scans without selectable text cannot be converted.",
  "pdf-to-word.without-text": "Page {pages}: no text, kept as a picture.",
  "pdf-to-word.unreadable": "{count, plural, one {# character} other {# characters}} could not be read because the original file does not say which letters they are.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
