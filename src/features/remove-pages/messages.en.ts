import type vi from "./messages.vi";

const messages = {
  "remove-pages.progress": "Keeping page {current} of {total}",
  "remove-pages.error.empty": "Select at least one page to remove.",
  "remove-pages.error.all": "Keep at least one page.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
