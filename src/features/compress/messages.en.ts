import type vi from "./messages.vi";

const messages = {
  "compress.submit": "Compress PDF",
  "compress.done": "Reduced from {before} to {after}, {saving} less",
  "compress.unchanged": "The file could not be made smaller",
  "compress.level": "Compression",
  "compress.level.lossless": "Same quality",
  "compress.level.light": "Light",
  "compress.level.balanced": "Medium",
  "compress.level.strong": "Strong",
  "compress.help.lossless": "Images do not change, and the file usually gets only a little smaller.",
  "compress.help.light": "Images look almost the same and still print well.",
  "compress.help.balanced": "Images are clear on screen and in everyday prints.",
  "compress.help.strong": "The smallest file. Images look soft when you zoom in.",
  "compress.help": "Text and drawings always stay sharp. A file that is mostly text gets only a little smaller.",
  "compress.server": "Use the server",
  "compress.server-help": "Try this when this device is too slow or the file is still too large. Requires an upload.",
  "compress.web": "Fast web view",
  "compress.web-help": "Orders the file so that the first page shows before the rest has loaded. It does not get smaller and may grow slightly. Requires an upload to the server.",
  "compress.web-submit": "Prepare for fast web view",
  "compress.web-done": "Ready for fast web view",
  "compress.server-limit": "The server takes files up to {size} MB and {pages} pages.",
  "compress.reading": "Reading the file",
  "compress.images": "Reducing image {image} of {total}",
  "compress.packing": "Compressing data",
  "compress.not-smaller": "This file is already well compressed. The original was kept.",
  "compress.signature-invalid": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
