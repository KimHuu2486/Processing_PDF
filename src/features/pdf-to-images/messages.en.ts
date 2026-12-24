import type vi from "./messages.vi";

const messages = {
  "pdf-to-images.submit.pages": "Save as images",
  "pdf-to-images.submit.embedded": "Get images",
  "pdf-to-images.done.pages": "{count, plural, one {# image} other {# images}} saved",
  "pdf-to-images.done.embedded": "{count, plural, one {# image} other {# images}} found and saved",
  "pdf-to-images.mode": "What to save",
  "pdf-to-images.mode.pages": "Every page",
  "pdf-to-images.mode.embedded": "Images in the file",
  "pdf-to-images.format": "Image type",
  "pdf-to-images.format.jpg": "JPG",
  "pdf-to-images.format.png": "PNG",
  "pdf-to-images.format.webp": "WebP",
  "pdf-to-images.help.jpg": "Small files that open everywhere. Good for pages with photos.",
  "pdf-to-images.help.png": "The sharpest text and lines, in larger files.",
  "pdf-to-images.help.webp": "The smallest files, but some older apps cannot open them.",
  "pdf-to-images.help.embedded": "Saves the images placed in the file, unchanged where possible. Identical images are saved once. Drawings made of lines and text are not images, so they are left out.",
  "pdf-to-images.resolution": "Resolution",
  "pdf-to-images.resolution.screen": "For screens ({dpi} dpi)",
  "pdf-to-images.resolution.standard": "Standard ({dpi} dpi)",
  "pdf-to-images.resolution.print": "For printing ({dpi} dpi)",
  "pdf-to-images.quality": "Image quality",
  "pdf-to-images.quality.small": "Small file",
  "pdf-to-images.quality.standard": "Standard",
  "pdf-to-images.quality.best": "Highest",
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
