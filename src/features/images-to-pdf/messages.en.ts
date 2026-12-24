import type vi from "./messages.vi";

const messages = {
  "images-to-pdf.help": "Each image becomes one A4 page, portrait or landscape to suit the image.",
  "images-to-pdf.types": "JPG, PNG, WebP, BMP or SVG images",
  "images-to-pdf.svg-help": "SVG drawings become ordinary images, and their text uses the fonts on this device.",
  "images-to-pdf.svg-partial": "Parts stored outside the file cannot be shown: {names}",
  "images-to-pdf.submit": "Create PDF",
  "images-to-pdf.done": "PDF created from {count, plural, one {# image} other {# images}}",
  "images-to-pdf.first-frame": "Page {pages}: only the first frame of the animated image is included.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
