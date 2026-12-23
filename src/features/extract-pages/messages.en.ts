import type vi from "./messages.vi";

const messages = {
  "extract-pages.progress": "Extracting page {current} of {total}",
  "extract-pages.error.empty": "Select at least one page to extract.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
