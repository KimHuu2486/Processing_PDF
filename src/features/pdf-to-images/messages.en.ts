import type vi from "./messages.vi";

const messages = {
  "pdf-to-images.progress": "Saving page {page} of {total}",
  "pdf-to-images.no-webp": "This browser cannot save WebP images. Choose JPG or PNG.",
  "pdf-to-images.lower-resolution":
    "Page {pages} is too large, so it was saved at a lower resolution than you chose.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
