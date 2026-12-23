import type vi from "./messages.vi";

const messages = {
  "organize.notice": "Drag pages to reorder them, or use the move buttons on each page.",
  "organize.drop-title": "Choose a PDF file to organize",
  "organize.restore": "Restore pages",
  "organize.remaining": "{pages}/{total} pages left · {size}",
  "organize.sortable": "Sortable PDF pages",
  "organize.page-label": "original page {page}",
  "organize.position": "Position {position} · Page {page}",
  "organize.rotate": "Rotate page {page} right",
  "organize.remove": "Delete page {page}",
  "organize.submit": "Create organized PDF",
  "organize.progress": "Organizing page {current}/{total}",
  "organize.error.last-page": "The resulting PDF must keep at least one page.",
  "organize.insert-progress": "Inserting blank page {current} of {total}",
  "organize.reverse-progress": "Reversing page {current} of {total}",
  "organize.error.insert": "Choose where to insert blank pages and how many, from 1 to 1000.",
  "organize.error.paper-size": "Each side of the paper must be 3 to 14400 pt.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
