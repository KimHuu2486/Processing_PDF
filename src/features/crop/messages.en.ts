import type vi from "./messages.vi";

const messages = {
  "crop.warning": "The cropped part is only hidden and can be brought back. Do not use this tool to remove sensitive information.",
  "crop.frame": "Area to keep. Use the arrow keys to move it, hold Shift to move faster.",
  "crop.corner.north-west": "Top left corner",
  "crop.corner.north-east": "Top right corner",
  "crop.corner.south-west": "Bottom left corner",
  "crop.corner.south-east": "Bottom right corner",
  "crop.top": "Top (mm)",
  "crop.right": "Right (mm)",
  "crop.bottom": "Bottom (mm)",
  "crop.left": "Left (mm)",
  "crop.reset-frame": "Reset frame",
  "crop.scope": "Apply to",
  "crop.scope-page": "This page",
  "crop.scope-all": "All pages",
  "crop.missing-frame": "Drag a corner of the frame or enter the margins to crop.",
  "crop.check-fields": "Check the marked fields.",
  "crop.submit": "Crop",
  "crop.done": "{count, plural, one {# page} other {# pages}} cropped",
  "crop.progress": "Cropping page {current}/{total}",
  "crop.error.pages-too-small": "The area to keep is too small on page {pages}. Each side needs at least 13 mm.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
