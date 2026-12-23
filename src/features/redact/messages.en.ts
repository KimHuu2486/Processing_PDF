import type vi from "./messages.vi";

const messages = {
  "redact.reading": "Reading page {page} of {total}",
  "redact.progress": "Removing content on page {page} of {total}",
  "redact.checking": "Checking the result: page {page} of {total}",
  "redact.error.no-areas": "Mark at least one area to remove.",
  "redact.error.area": "A marked area on page {page} is not valid or lies outside the page.",
  "redact.error.settings": "The sharpness must be between {min} and {max} dpi.",
  "redact.error.check": "The removal could not be confirmed, so no new file was made. Your original file is unchanged.",
  "redact.warning.images": "Page {pages} became an image: its text can no longer be selected, searched or copied, and its links and form fields are gone.",
  "redact.warning.linked-pages": "Page {pages} also became an image, because it held hidden content of a redacted page.",
  "redact.warning.repeated": "The removed content is still visible elsewhere on page {pages}. Mark those places too if needed.",
  "redact.warning.no-text": "Areas on page {pages} hold no readable text, so other pages were not searched for it. Please check them yourself.",
  "redact.warning.bookmarks": "Bookmarks that mention the removed content were left out.",
  "redact.warning.notes": "Notes or links that mention the removed content were left out on page {pages}.",
  "redact.warning.links": "Links on page {pages} to pages that became images no longer work.",
  "redact.warning.attachments": "Attached files were left out, because they may hold the removed content.",
  "redact.warning.fields": "Form fields on page {pages} became page content and can no longer be edited.",
  "redact.warning.undrawn-fields": "Some form fields on page {pages} stored no drawing and may be missing. Please check them.",
  "redact.warning.file-name": "The name of the new file contains the removed content. Rename it before you share it.",
  "redact.warning.resolution": "Page {pages} is so large that its image is less sharp than you chose.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
