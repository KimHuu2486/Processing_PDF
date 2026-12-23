import type vi from "./messages.vi";

const messages = {
  "metadata.error.no-change": "Change at least one detail.",
  "metadata.error.characters": "The details contain control characters that cannot be used. Delete them and type again.",
  "metadata.warning.extra-details": "Some extra details stored by other apps were not kept.",
  "metadata.warning.comment-authors": "Comments in the file still show who wrote them.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
