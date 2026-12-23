import type vi from "./messages.vi";

const messages = {
  "remove-pages.progress": "Keeping page {current} of {total}",
  "remove-pages.error.empty": "Select at least one page to remove.",
  "remove-pages.error.all": "Keep at least one page.",
  "remove-pages.submit": "Delete {count, plural, one {# page} other {# pages}}",
  "remove-pages.submit-empty": "Delete pages",
  "remove-pages.done": "{count, plural, one {# page} other {# pages}} deleted",
  "remove-pages.find": "Find blank pages",
  "remove-pages.finding": "Looking for blank pages",
  "remove-pages.found": "{count, plural, one {# blank page} other {# blank pages}} selected. Check before you delete.",
  "remove-pages.found-none": "No blank pages found.",
  "remove-pages.nearly-blank": "Find almost blank pages too",
  "remove-pages.nearly-blank-help": "Includes pages with only a page number or scanner specks. Pages with a dark background never count as blank.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
