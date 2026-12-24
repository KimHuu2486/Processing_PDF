import type vi from "./messages.vi";

const messages = {
  "unlock.common": "Password shared by the files",
  "unlock.common-help": "For files with another password, you are asked separately after the run.",
  "unlock.step-help": "You are asked for the password of each file when you choose it. Passwords are not saved.",
  "unlock.step-summary": "Asks for passwords when you choose files",
  "unlock.password": "Password of the file",
  "unlock.missing": "Enter the password of the file.",
  "unlock.missing-owner": "Enter the owner password of the file.",
  "unlock.no-password-needed": "This file opens without a password. You can remove the rest of its protection right away.",
  "unlock.submit": "Remove password",
  "unlock.done": "Password removed",
  "unlock.note": "Anyone who has the new file can open it.",

  "unlock.error.not-protected": "This file has no password and no limits.",
  "unlock.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
