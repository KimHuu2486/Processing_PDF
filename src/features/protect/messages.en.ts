import type vi from "./messages.vi";

const messages = {
  "protect.error.no-password": "Enter a password to open the file, or choose what to limit and enter an owner password.",
  "protect.error.owner-password": "Limits need an owner password that differs from the password to open the file.",
  "protect.error.password-characters": "The password has characters that many apps cannot enter, such as emoji. Use letters, digits and punctuation.",
  "protect.error.password-direction": "The password mixes right-to-left letters with others, so other apps may not open the file. Use one kind of letters.",
  "protect.error.password-length": "The password is too long. The limit is {max} bytes, about 127 letters without accents.",
  "protect.error.permissions": "The choice of limits is not valid.",
  "protect.warning.accents": "The password has accents or special characters. Some apps or keyboards may not enter it correctly.",
  "protect.warning.limits": "Some apps may ignore these limits.",
  "protect.warning.signature": "The file has a digital signature. It is no longer valid in the new file.",
  "protect.warning.archive": "The original follows the PDF/A archive standard, which does not allow passwords, so the new file no longer follows it.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
