import type vi from "./messages.vi";

const messages = {
  "page-size.resize-progress": "Resizing page {current} of {total}",
  "page-size.margins-progress": "Adding margins to page {current} of {total}",
  "page-size.error.paper": "Each side of the paper must be 3 to 14400 pt.",
  "page-size.error.margins": "Margins must be 0 to 1440 pt, with at least one above 0.",
  "page-size.error.no-pages": "Select at least one page.",
  "page-size.error.page-too-small": "Page {page} is too small for the chosen margins. Reduce them or let the page grow.",
  "page-size.warning.cut-off": "Page {pages}: the content is larger than the new paper, so part of it is hidden. That part is still in the file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
