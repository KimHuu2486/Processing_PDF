import type vi from "./messages.vi";

const messages = {
  "unlock.error.not-protected": "This file has no password and no limits.",
  "unlock.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
