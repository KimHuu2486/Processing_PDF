import type vi from "./messages.vi";

const messages = {
  "deskew.submit": "Straighten pages",
  "deskew.done": "Pages straightened",
  "deskew.limit-range": "Pages tilted by up to 10 degrees are turned back, using their lines of text. Pages with little text stay as they are.",
  "deskew.limit-corners": "Corners that turn out of the page are cut off.",
  "deskew.done-count": "{count, plural, one {# page} other {# pages}} straightened",
  "deskew.unchanged": "No page needed straightening",
  "deskew.unchanged-file": "The result is identical to the original file.",
  "deskew.turned": "Straightened: page {pages}.",
  "deskew.unclear": "Page {pages}: the angle could not be measured, so nothing was changed there.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
