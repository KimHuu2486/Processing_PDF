import type vi from "./messages.vi";

const messages = {
  "pdf-to-excel.submit": "Get tables as Excel",
  "pdf-to-excel.done": "Tables saved as Excel",
  "pdf-to-excel.limit-lines": "Only tables with drawn lines are taken. Text outside of tables is left out.",
  "pdf-to-excel.limit-numbers": "Numbers that can be read in several ways, such as 1,234 or 1.234, stay text. Check them before you calculate.",
  "pdf-to-excel.done-count": "{count, plural, one {# table saved on its own sheet} other {# tables saved, each on its own sheet}}",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
