import type vi from "./messages.vi";

const messages = {
  "merge.notice": "Files are only processed in your device's memory.",
  "merge.drop-title": "Drop PDF files here",
  "merge.drop-description": "Choose two or more files. You can add files several times.",
  "merge.order": "Document order",
  "merge.summary":
    "{files, plural, one {# file} other {# files}} · {pages, plural, one {# page} other {# pages}} · {size}",
  "merge.sortable": "Sortable PDF files",
  "merge.submit": "Merge PDF",
  "merge.progress": "Merging file {file}/{files} · page {page}/{pages}",
  "merge.error.too-few": "At least two PDF files are needed to merge.",
  "merge.alternate-progress": "Mixing pages from file {file} of {files}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
