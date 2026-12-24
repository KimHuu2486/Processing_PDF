export interface JpegHeader {
  readonly width: number;
  readonly height: number;
  readonly components: number;
}

interface Segment {
  readonly marker: number;
  readonly start: number;
  readonly end: number;
}

const START_OF_SCAN = 0xda;
const COMMENT = 0xfe;
const NOT_FRAMES = new Set([0xc4, 0xc8, 0xcc]);

/** The segments before the image data. Throws if the header is damaged. */
function headerSegments(bytes: Uint8Array): Segment[] {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Not a JPEG");
  const segments: Segment[] = [];
  for (let start = 2; start + 4 <= bytes.length; ) {
    if (bytes[start] !== 0xff) break;
    const marker = bytes[start + 1];
    if (marker === 0xff) {
      start += 1; // fill byte
      continue;
    }
    const end = start + 2 + (bytes[start + 2] << 8) + bytes[start + 3];
    segments.push({ marker, start, end });
    if (marker === START_OF_SCAN) return segments;
    start = end;
  }
  throw new Error("JPEG without image data");
}

/** Undefined if the bytes are not a readable JPEG. */
export function jpegHeader(bytes: Uint8Array): JpegHeader | undefined {
  let segments: Segment[];
  try {
    segments = headerSegments(bytes);
  } catch {
    return undefined;
  }
  const frame = segments.find(({ marker }) => marker >= 0xc0 && marker <= 0xcf && !NOT_FRAMES.has(marker));
  if (!frame) return undefined;
  const at = frame.start + 5;
  return {
    height: (bytes[at] << 8) | bytes[at + 1],
    width: (bytes[at + 2] << 8) | bytes[at + 3],
    components: bytes[at + 4],
  };
}

/**
 * Removes the Exif orientation and colour profile, which browsers apply but PDF
 * viewers ignore. JFIF and Adobe segments stay: they say how colours are coded.
 */
export function withoutViewerHints(bytes: Uint8Array): Blob {
  const segments = headerSegments(bytes);
  const kept = segments.filter(({ marker }) =>
    !((marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === COMMENT));
  const parts = [
    bytes.subarray(0, 2),
    ...kept.map(({ start, end }) => bytes.subarray(start, end)),
    bytes.subarray(segments[segments.length - 1].end),
  ];
  // One piece: Firefox cannot decode a JPEG from a Blob that starts with a few bytes.
  const whole = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return new Blob([whole], { type: "image/jpeg" });
}
