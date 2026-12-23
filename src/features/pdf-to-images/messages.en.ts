import type vi from "./messages.vi";

const messages = {
  "pdf-to-images.progress": "Saving page {page} of {total}",
  "pdf-to-images.no-webp": "This browser cannot save WebP images. Choose JPG or PNG.",
  "pdf-to-images.lower-resolution":
    "Page {pages} is too large, so it was saved at a lower resolution than you chose.",
  "pdf-to-images.extracting": "Extracting image {image} of {total}",
  "pdf-to-images.no-images": "This file has no images to extract. You can save whole pages as images instead.",
  "pdf-to-images.only-inline-images":
    "The images in this file are part of the page content and cannot be extracted. You can save whole pages as images instead.",
  "pdf-to-images.inline-images":
    "Page {pages} has small images that are part of the page content. They were not extracted.",
  "pdf-to-images.image-reduced": "Some images are very large, so they were saved at a smaller size.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
