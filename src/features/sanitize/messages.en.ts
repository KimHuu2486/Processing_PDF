import type vi from "./messages.vi";

const messages = {
  "sanitize.submit": "Sanitize PDF",
  "sanitize.done": "File sanitized",
  "sanitize.limit-removes": "Removes scripts, automatic actions, attachments, sound, video, document details, hidden layers and digital signatures.",
  "sanitize.limit-keeps": "Stays in the file: comments and the names of their authors, text typed into forms, bookmarks, details stored inside pictures, text that is covered or has the color of the background, and anything outside the page area.",
  "sanitize.limit-not-redaction": "This does not replace redaction of sensitive content that is visible on the pages.",
  "sanitize.links": "Also remove web and mail links",
  "sanitize.links-help": "The text of the links stays on the page.",
  "sanitize.removed-javascript": "Removed JavaScript: {count}",
  "sanitize.removed-actions": "Removed actions that run by themselves or open programs and files: {count}",
  "sanitize.removed-embeddedFiles": "Removed attached files: {count}",
  "sanitize.removed-multimedia": "Removed sound, video and 3D content: {count}",
  "sanitize.removed-xfa": "Removed XFA forms: {count}",
  "sanitize.removed-metadata": "Removed document details such as author, title and dates: {count}",
  "sanitize.removed-privateData": "Removed private data of the apps that made the file: {count}",
  "sanitize.removed-signatures": "Removed digital signatures: {count}",
  "sanitize.removed-hiddenLayers": "Removed hidden layers: {count}",
  "sanitize.removed-hiddenAnnotations": "Removed hidden annotations: {count}",
  "sanitize.removed-externalReferences": "Removed references to outside files: {count}",
  "sanitize.removed-links": "Removed web and mail links: {count}",
  "sanitize.nothing": "Nothing of the kinds listed was found. Earlier versions stored in the file, if any, were dropped.",
  "sanitize.layers-merged": "Visible layers are now part of the page.",
  "sanitize.structure-removed": "Tags for screen readers were removed because they could repeat text of a hidden layer.",
  "sanitize.signature-lost": "The result is no longer digitally signed.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
