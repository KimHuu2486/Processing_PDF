import type vi from "./messages.vi";

const messages = {
  "metadata.submit": "Save details",
  "metadata.done": "New details saved",
  "metadata.clear": "Remove all details",
  "metadata.clear-help":
    "Removes the title, author, creation date and other details, including those added by other apps. The pages do not change.",
  "metadata.several": "Open one file at a time to view or edit its details. With several files, you can remove the details of all of them at once.",
  "metadata.cleared": "All details removed",
  "metadata.reading": "Reading the details",
  "metadata.title": "Title",
  "metadata.author": "Author",
  "metadata.subject": "Subject",
  "metadata.keywords": "Keywords",
  "metadata.creator": "Written with",
  "metadata.producer": "PDF made with",
  "metadata.pages": "Pages",
  "metadata.page-size": "Page size",
  "metadata.size": "{width} × {height} mm",
  "metadata.size-of-pages": "{width} × {height} mm ({count, plural, one {# page} other {# pages}})",
  "metadata.more-sizes": "and {count, plural, one {# other size} other {# other sizes}}",
  "metadata.file-size": "File size",
  "metadata.created": "Created",
  "metadata.modified": "Modified",
  "metadata.version": "PDF version",
  "metadata.form": "Has a form",
  "metadata.attachments": "Has attachments",
  "metadata.tagged": "Has structure for screen readers",
  "metadata.yes": "Yes",
  "metadata.no": "No",
  "metadata.unknown": "Not stated",
  "metadata.error.no-change": "Change at least one detail.",
  "metadata.error.characters": "The details contain control characters that cannot be used. Delete them and type again.",
  "metadata.warning.extra-details": "Some extra details stored by other apps were not kept.",
  "metadata.warning.comment-authors": "Comments in the file still show who wrote them.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
