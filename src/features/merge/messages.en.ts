import type vi from "./messages.vi";

const messages = {
  "merge.summary":
    "{files, plural, one {# file} other {# files}}, {pages, plural, one {# page} other {# pages}}, {size}",
  "merge.submit": "Merge PDF",
  "merge.missing": "Add at least one more file to merge.",
  "merge.done": "{files, plural, one {# file} other {# files}} merged",
  "merge.progress": "Merging file {file} of {files}",
  "merge.error.too-few": "At least two PDF files are needed to merge.",
  "merge.alternate-progress": "Mixing pages from file {file} of {files}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
