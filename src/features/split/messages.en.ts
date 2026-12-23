import type vi from "./messages.vi";

const messages = {
  "split.start": "From page",
  "split.end": "To page",
  "split.submit": "Split PDF",
  "split.done": "{count, plural, one {# page} other {# pages}} split off",
  "split.progress": "Splitting off page {page}, last page {end}",
  "split.files-progress": "Creating file {file} of {files}",
  "split.error.no-ranges": "Enter at least one page range.",
  "split.error.every": "Pages per file must be a whole number of 1 or more.",
  "split.error.no-even-pages": "The file has only one page, so there are no even pages.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
