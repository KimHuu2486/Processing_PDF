import type vi from "./messages.vi";

const messages = {
  "attachments.submit": "Attach to the PDF",
  "attachments.done": "{count, plural, one {# file} other {# files}} attached",
  "attachments.inside": "Files in this PDF",
  "attachments.reading": "Looking for attachments",
  "attachments.none": "This PDF has no attachments.",
  "attachments.save": "Save {name}",
  "attachments.save-all": "Save all (ZIP)",
  "attachments.save-all-failed": "The ZIP file could not be made. Save the files one by one.",
  "attachments.to-add": "Files to add",
  "attachments.add": "Add attachments",
  "attachments.add-help":
    "Any type of file works. To see attachments, the PDF must be opened in a PDF reader app. Many browsers do not show them.",
  "attachments.extract-progress": "Saving file {current}",
  "attachments.error.none": "This PDF has no attached files.",
  "attachments.error.empty": "Choose at least one file to attach.",
  "attachments.error.damaged": "The attached files are damaged and could not be saved.",
  "attachments.warning.damaged": "{count, plural, one {# attached file is} other {# attached files are}} damaged and could not be saved.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
