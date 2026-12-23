import type vi from "./messages.vi";

const messages = {
  "page-numbers.from": "From page",
  "page-numbers.to": "To page",
  "page-numbers.start-number": "First number",
  "page-numbers.position": "Position",
  "page-numbers.position.top-left": "Top left",
  "page-numbers.position.top-center": "Top center",
  "page-numbers.position.top-right": "Top right",
  "page-numbers.position.bottom-left": "Bottom left",
  "page-numbers.position.bottom-center": "Bottom center",
  "page-numbers.position.bottom-right": "Bottom right",
  "page-numbers.font-size": "Font size (pt)",
  "page-numbers.margin": "Margin (mm)",
  "page-numbers.submit": "Add page numbers",
  "page-numbers.preview-page": "Preview page",
  "page-numbers.progress": "Numbering page {current}/{total}",
  "page-numbers.error.settings": "Check the marked fields.",
  "page-numbers.preview-none": "This page gets no number.",
  "page-numbers.done": "{count, plural, one {# page} other {# pages}} numbered",
  "page-numbers.header-footer-progress": "Adding header and footer to page {current} of {total}",
  "page-numbers.error.no-page-token": "The number format must contain {token}.",
  "page-numbers.error.style-range": "This number style only works for numbers from 1 to 3999.",
  "page-numbers.error.characters": "These characters cannot be written: {characters}. Remove them.",
  "page-numbers.error.empty": "Enter text for at least one place in the header or footer.",
  "page-numbers.error.page-too-small": "Page {page} is too small for the chosen margin. Reduce the margin or leave this page out.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
