import type vi from "./messages.vi";

const messages = {
  "page-layout.sheet-progress": "Placing page {current} of {total}",
  "page-layout.halves-progress": "Cutting page {current} of {total}",
  "page-layout.error.settings": "The pages per sheet, paper size, margin or gap is not valid.",
  "page-layout.error.no-pages": "Select at least one page to cut in half.",
  "page-layout.error.unreadable-page": "The content of page {page} could not be read.",
  "page-layout.warning.fields-flattened": "Form fields became page content and can no longer be filled in.",
  "page-layout.warning.fields-missing": "Some form fields have no stored appearance, so their content is not in the result.",
  "page-layout.warning.links-removed": "Links on the pages can no longer be clicked.",
  "page-layout.warning.notes-removed": "Comments can no longer be opened. What they show on the page is kept.",
  "page-layout.warning.hidden-half": "The other half of each page is hidden, not deleted, and can be recovered. To remove it, use Redact PDF.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
