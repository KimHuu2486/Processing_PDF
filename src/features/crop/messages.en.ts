import type vi from "./messages.vi";

const messages = {
  "crop.warning-title": "Cropping is not redaction.",
  "crop.warning": "Content outside the visible area is only hidden with a CropBox and can still be recovered. Do not use this tool to remove sensitive data.",
  "crop.drop-title": "Choose a PDF file to crop",
  "crop.previous": "Previous",
  "crop.next": "Next",
  "crop.frame": "Frame of the PDF area to keep. Use the arrow keys to move it; hold Shift to move faster.",
  "crop.corner": "Change the {corner} corner of the crop area",
  "crop.margins": "Margins to hide (%)",
  "crop.reset-frame": "Reset frame",
  "crop.top": "Top",
  "crop.right": "Right",
  "crop.bottom": "Bottom",
  "crop.left": "Left",
  "crop.scope": "Apply this frame",
  "crop.scope-page": "Only page {page}",
  "crop.scope-all": "All {count} pages in the same proportion",
  "crop.submit": "Apply CropBox",
  "crop.hint": "The area to keep must be at least 36 × 36 pt. Margins follow the displayed orientation of each page.",
  "crop.progress": "Cropping page {current}/{total}",
  "crop.error.pages-too-small": "The area to keep must be at least 36 × 36 pt. Pages that are too small: {pages}.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
