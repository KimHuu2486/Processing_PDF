import type vi from "./messages.vi";

const messages = {
  "split.start": "From page",
  "split.end": "To page",
  "split.submit": "Split PDF",
  "split.done": "{count, plural, one {# page} other {# pages}} split off",
  "split.progress": "Splitting off page {page}, last page {end}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
