import type vi from "./messages.vi";

const messages = {
  "rotate.progress": "Rotating page {current} of {total}",
  "rotate.error.empty": "Select at least one page to rotate.",
  "rotate.left": "Rotate left",
  "rotate.right": "Rotate right",
  "rotate.hint": "With no pages selected, the rotate buttons turn every page.",
  "rotate.submit": "Save PDF",
  "rotate.missing": "Rotate at least one page before you save.",
  "rotate.done": "{count, plural, one {# page} other {# pages}} rotated",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
