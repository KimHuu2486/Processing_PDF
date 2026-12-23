import type vi from "./messages.vi";

const messages = {
  "split.submit": "Split PDF",
  "split.method": "How to split",
  "split.method.ranges": "By ranges",
  "split.method.single": "Every page",
  "split.method.every": "Equal parts",
  "split.method.parity": "Odd and even",
  "split.ranges": "Page ranges",
  "split.ranges-help": "Each range becomes a file. Separate them with commas, such as 1-3, 4, 5-.",
  "split.every": "Pages per file",
  "split.parity": "Pages to take",
  "split.parity.both": "Both",
  "split.parity.odd": "Odd pages",
  "split.parity.even": "Even pages",
  "split.count": "Result: {count, plural, one {# file} other {# files}}.",
  "split.done": "Split into {count, plural, one {# file} other {# files}}",
  "split.files-progress": "Creating file {file} of {files}",
  "split.error.no-ranges": "Enter at least one page range.",
  "split.error.every": "Pages per file must be a whole number of 1 or more.",
  "split.error.no-even-pages": "The file has only one page, so there are no even pages.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
