import type vi from "./messages.vi";

const messages = {
  "bookmarks.error.title": "Every bookmark needs a name of at most 1000 characters.",
  "bookmarks.error.link": "Links must start with http://, https:// or mailto:.",
  "bookmarks.error.too-many": "There are too many bookmarks: at most {count}, in {depth} levels.",
  "bookmarks.warning.actions-removed": "Some bookmarks ran a command or opened another file. Their names were kept and the commands removed.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
