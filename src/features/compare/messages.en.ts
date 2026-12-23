import type vi from "./messages.vi";

const messages = {
  "compare.progress": "Comparing page {page} of {total}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
