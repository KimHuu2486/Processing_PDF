// Minimal baseline JPEG encoder: every 8x8 block is one flat colour, so only DC
// coefficients are needed. Enough for orientation, colour-space and EXIF fixtures.

export type BlockColor = (blockX: number, blockY: number) => number[];

function segment(marker: number, data: number[] | Buffer): Buffer {
  const body = Buffer.from(data);
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
}

/** Components are stored as given: 1 = gray, 3 = YCbCr, 4 = CMYK. */
export function encodeJpeg(width: number, height: number, components: number, color: BlockColor, app: Buffer[] = []): Buffer {
  const entropy: number[] = [];
  let buffer = 0;
  let pending = 0;
  const write = (value: number, length: number) => {
    for (let bit = length - 1; bit >= 0; bit -= 1) {
      buffer = (buffer << 1) | ((value >> bit) & 1);
      pending += 1;
      if (pending === 8) {
        entropy.push(buffer);
        if (buffer === 0xff) entropy.push(0);
        buffer = 0;
        pending = 0;
      }
    }
  };
  const previous = new Array<number>(components).fill(0);
  for (let y = 0; y < Math.ceil(height / 8); y += 1) {
    for (let x = 0; x < Math.ceil(width / 8); x += 1) {
      color(x, y).forEach((sample, component) => {
        // With a quantiser of 8, the DC coefficient of a flat block is sample - 128.
        const dc = Math.round(sample) - 128;
        const difference = dc - previous[component];
        previous[component] = dc;
        const size = difference === 0 ? 0 : Math.floor(Math.log2(Math.abs(difference))) + 1;
        write(size, 4); // DC table: categories 0-11, all 4-bit codes
        write(difference < 0 ? difference + (1 << size) - 1 : difference, size);
        write(0, 1); // AC table: end of block
      });
    }
  }
  if (pending) write((1 << (8 - pending)) - 1, 8 - pending);

  const ids = Array.from({ length: components }, (_, index) => index + 1);
  const counts = (length: number, count: number) => Array.from({ length: 16 }, (_, i) => (i === length - 1 ? count : 0));
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    ...app,
    segment(0xdb, [0, ...new Array<number>(64).fill(8)]),
    segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, components, ...ids.flatMap((id) => [id, 0x11, 0])]),
    segment(0xc4, [0x00, ...counts(4, 12), 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    segment(0xc4, [0x10, ...counts(1, 1), 0]),
    segment(0xda, [components, ...ids.flatMap((id) => [id, 0]), 0, 63, 0]),
    Buffer.from(entropy),
    Buffer.from([0xff, 0xd9]),
  ]);
}

/** APP1 Exif block with an orientation tag and a GPS position (10.775 N). */
function exifSegment(orientation: number): Buffer {
  const tiff = Buffer.alloc(92);
  tiff.write("II*\0", 0, "latin1");
  tiff.writeUInt32LE(8, 4);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  tiff.writeUInt16LE(2, 8);
  entry(10, 0x0112, 3, 1, orientation);
  entry(22, 0x8825, 4, 1, 38); // GPS IFD
  tiff.writeUInt16LE(2, 38);
  entry(40, 0x0001, 2, 2, 0x004e); // latitude ref "N"
  entry(52, 0x0002, 5, 3, 68); // latitude, three rationals
  [10, 1, 46, 1, 30, 1].forEach((value, index) => tiff.writeUInt32LE(value, 68 + index * 4));
  return segment(0xe1, Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]));
}

/** 32x16 colour JPEG with a distinct left half, so orientation is visible. */
export function jpegWithExif({ orientation = 1 }: { orientation?: number } = {}): Buffer {
  return encodeJpeg(32, 16, 3, (x) => (x < 2 ? [76, 85, 255] : [150, 44, 21]), [exifSegment(orientation)]);
}

export function cmykJpeg(width = 32, height = 16): Buffer {
  const adobe = segment(0xee, Buffer.from("Adobe\0d\0\0\0\0\0", "latin1"));
  return encodeJpeg(width, height, 4, (x, y) => [(x * 60) % 256, (y * 90) % 256, 128, 200], [adobe]);
}
