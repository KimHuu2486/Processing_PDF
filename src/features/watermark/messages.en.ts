import type vi from "./messages.vi";

const messages = {
  "watermark.progress": "Adding the watermark to page {current} of {total}",
  "watermark.background-progress": "Adding the background to page {current} of {total}",
  "watermark.error.settings": "The size, opacity, angle or color is not valid.",
  "watermark.error.empty-text": "Enter the text to put on the pages.",
  "watermark.error.characters": "These characters cannot be written: {characters}. Remove them or use an image.",
  "watermark.error.no-pages": "Select at least one page.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
