import type vi from "./messages.vi";

const messages = {
  "split.notice": "Page numbers start at 1. The first and last page are both included.",
  "split.drop-title": "Choose a PDF file",
  "split.start": "First page",
  "split.end": "Last page",
  "split.submit": "Extract page range",
  "split.progress": "Extracting page {page}/{end}",
  "split.files-progress": "Creating file {file} of {files}",
  "split.error.no-ranges": "Enter at least one page range.",
  "split.error.every": "Pages per file must be a whole number of 1 or more.",
  "split.error.no-even-pages": "The file has only one page, so there are no even pages.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
