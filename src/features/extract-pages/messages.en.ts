import type vi from "./messages.vi";

const messages = {
  "extract-pages.progress": "Extracting page {current} of {total}",
  "extract-pages.error.empty": "Select at least one page to extract.",
  "extract-pages.submit": "Save {count, plural, one {# page} other {# pages}}",
  "extract-pages.submit-empty": "Save pages",
  "extract-pages.done": "{count, plural, one {# page} other {# pages}} saved",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
