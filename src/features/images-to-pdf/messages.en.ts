import type vi from "./messages.vi";

const messages = {
  "images-to-pdf.notice": "Each image becomes one A4 page, portrait or landscape to suit it, on white with a 24 pt margin.",
  "images-to-pdf.drop-title": "Drop JPG or PNG images here",
  "images-to-pdf.drop-description": "You can add images several times, then reorder and rotate each one.",
  "images-to-pdf.order": "Image order",
  "images-to-pdf.submit": "Create PDF from images",
  "images-to-pdf.first-frame": "Page {pages}: only the first frame of the animated image is included.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
