import type vi from "./messages.vi";

const messages = {
  "compress.reading": "Reading the file",
  "compress.images": "Reducing image {image} of {total}",
  "compress.packing": "Compressing data",
  "compress.not-smaller": "This file is already well compressed. The original was kept.",
  "compress.signature-invalid": "The file has a digital signature. It is no longer valid in the new file.",
} as const satisfies Record<keyof typeof vi, string>;

export default messages;
