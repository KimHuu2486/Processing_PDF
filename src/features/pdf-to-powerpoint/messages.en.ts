import type vi from "./messages.vi";

const messages = {
  "pdf-to-powerpoint.submit": "Convert to PowerPoint",
  "pdf-to-powerpoint.done": "{count, plural, one {# slide} other {# slides}} created",
  "pdf-to-powerpoint.sharpness": "Slide sharpness",
  "pdf-to-powerpoint.sharpness.standard": "Standard",
  "pdf-to-powerpoint.sharpness.high": "High, larger file",
  "pdf-to-powerpoint.notice": "Each page becomes an image on a slide. Text on slides cannot be edited.",
  "pdf-to-powerpoint.progress": "Creating slide {page} of {total}",
  "pdf-to-powerpoint.mixed-sizes":
    "All slides use the size of the first page. Page {pages} has another size, so it was scaled and centered on its slide.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
