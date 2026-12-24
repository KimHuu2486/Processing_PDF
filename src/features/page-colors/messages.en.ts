import type vi from "./messages.vi";

const messages = {
  "page-colors.submit": "Change page colors",
  "page-colors.done": "Colors changed on {count, plural, one {# page} other {# pages}}",
  "page-colors.mode": "Colors",
  "page-colors.mode.grayscale": "Grayscale",
  "page-colors.mode.invert": "Inverted",
  "page-colors.grayscale-notice":
    "Pages display and print in grayscale, and text can still be selected. The original colors stay inside the file, so it does not get smaller. Notes and form fields keep their colors.",
  "page-colors.invert-notice": "Every color on the page is inverted, including photos. Text can still be selected. Notes and form fields keep their colors.",
  "page-colors.grayscale-progress": "Turning page {page} of {total} to grayscale",
  "page-colors.invert-progress": "Inverting page {page} of {total}",
  "page-colors.annotations-kept": "Page {pages}: notes and form fields keep their colors.",
  "page-colors.signature-invalid": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
