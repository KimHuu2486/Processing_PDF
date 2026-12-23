import type vi from "./messages.vi";

const messages = {
  "attachments.extract-progress": "Saving file {current}",
  "attachments.error.none": "This PDF has no attached files.",
  "attachments.error.empty": "Choose at least one file to attach.",
  "attachments.error.damaged": "The attached files are damaged and could not be saved.",
  "attachments.warning.damaged": "{count, plural, one {# attached file is} other {# attached files are}} damaged and could not be saved.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
