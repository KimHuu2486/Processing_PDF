import type vi from "./messages.vi";

const messages = {
  "images-to-pdf.help": "Each image becomes one A4 page, portrait or landscape to suit the image.",
  "images-to-pdf.submit": "Create PDF",
  "images-to-pdf.done": "PDF created from {count, plural, one {# image} other {# images}}",
  "images-to-pdf.first-frame": "Page {pages}: only the first frame of the animated image is included.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
