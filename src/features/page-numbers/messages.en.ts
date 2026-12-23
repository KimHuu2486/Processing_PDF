import type vi from "./messages.vi";

const messages = {
  "page-numbers.notice": "Pages outside the range stay as they are and get no number.",
  "page-numbers.drop-title": "Choose a PDF file to number",
  "page-numbers.range": "Page range",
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
  "page-numbers.font-size": "Font size (8–48 pt)",
  "page-numbers.margin": "Margin (0–72 pt)",
  "page-numbers.submit": "Add page numbers",
  "page-numbers.preview": "Position preview",
  "page-numbers.preview-page": "Page",
  "page-numbers.preview-hint": "The preview shows the position; the real size is measured in PDF points.",
  "page-numbers.progress": "Numbering page {current}/{total}",
  "page-numbers.error.settings": "The page number settings are not valid.",
  "page-numbers.header-footer-progress": "Adding header and footer to page {current} of {total}",
  "page-numbers.error.no-page-token": "The number format must contain {token}.",
  "page-numbers.error.style-range": "This number style only works for numbers from 1 to 3999.",
  "page-numbers.error.characters": "These characters cannot be written: {characters}. Remove them.",
  "page-numbers.error.empty": "Enter text for at least one place in the header or footer.",
  "page-numbers.error.page-too-small": "Page {page} is too small for the chosen margin. Reduce the margin or leave this page out.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
