import type vi from "./messages.vi";

const messages = {
  "rotate.progress": "Rotating page {current} of {total}",
  "rotate.error.empty": "Select at least one page to rotate.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
