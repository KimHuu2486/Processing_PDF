import type vi from "./messages.vi";

const messages = {
  "pdf-to-pdfa.submit": "Convert to PDF/A",
  "pdf-to-pdfa.done": "Converted to PDF/A",
  "pdf-to-pdfa.limit-password": "PDF/A does not allow passwords, so passwords and restrictions are removed.",
  "pdf-to-pdfa.limit-checked": "You only get a file that was checked against the standard.",
  "pdf-to-pdfa.pictures": "Turn every page into a picture",
  "pdf-to-pdfa.standard": "The file was checked and conforms to {standard}.",
  "pdf-to-pdfa.failed": "This file cannot be converted to PDF/A as it is, most often because a font is not embedded. You can turn every page into a picture, but then text can no longer be searched or copied.",
  "pdf-to-pdfa.as-pictures": "Every page is a picture, so text cannot be searched or copied.",
  "pdf-to-pdfa.unlocked": "The password and restrictions were removed. Anyone with this file can open it.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
