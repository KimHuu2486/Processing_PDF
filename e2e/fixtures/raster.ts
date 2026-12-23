import { deflateSync } from "node:zlib";

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length, 0);
  output.write(type, 4, "latin1");
  output.set(data, 8);
  output.writeUInt32BE(crc32(output.subarray(4, 8 + data.length)), 8 + data.length);
  return output;
}

function png(width: number, height: number, rows: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(rows)),
    pngChunk("IEND", new Uint8Array()),
  ]);
}

export function makePng(width = 8, height = 12, alpha = true): Buffer {
  const rows = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const offset = y * (1 + width * 4);
    for (let x = 0; x < width; x += 1) {
      rows.set([239, 68 + x * 3, 68 + y * 2, alpha && x % 2 ? 120 : 255], offset + 1 + x * 4);
    }
  }
  return png(width, height, rows);
}

/** 20 megapixels, a single colour, so it stays small on disk and large in memory. */
export function largePng(width = 5000, height = 4000): Buffer {
  const row = Buffer.alloc(1 + width * 4, 200);
  row[0] = 0;
  return png(width, height, Buffer.concat(new Array<Buffer>(height).fill(row)));
}

/** Lossless WebP of one colour: each VP8L prefix code holds a single symbol. */
export function makeWebp(width = 9, height = 7, [r, g, b] = [30, 120, 200]): Buffer {
  const bytes = [0x2f];
  let buffer = 0;
  let pending = 0;
  const write = (value: number, length: number) => {
    for (let bit = 0; bit < length; bit += 1) {
      buffer |= ((value >> bit) & 1) << pending;
      pending += 1;
      if (pending === 8) {
        bytes.push(buffer);
        buffer = 0;
        pending = 0;
      }
    }
  };
  write(width - 1, 14);
  write(height - 1, 14);
  write(0, 1); // no alpha
  write(0, 3); // version
  write(0, 3); // no transform, no colour cache, one prefix group
  for (const symbol of [g, r, b, 255]) {
    write(1, 1); // simple code
    write(0, 1); // one symbol
    write(1, 1); // 8-bit symbol
    write(symbol, 8);
  }
  write(0b0001, 4); // distance code: simple, one 1-bit symbol 0
  if (pending) bytes.push(buffer);

  const data = Buffer.from(bytes);
  const header = Buffer.alloc(20);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(12 + data.length + (data.length % 2), 4);
  header.write("WEBPVP8L", 8, "latin1");
  header.writeUInt32LE(data.length, 16);
  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
}

export function makeBmp(width = 9, height = 7): Buffer {
  const stride = Math.ceil((width * 3) / 4) * 4;
  const output = Buffer.alloc(54 + stride * height, 160);
  output.fill(0, 0, 54);
  output.write("BM", 0, "latin1");
  output.writeUInt32LE(output.length, 2);
  output.writeUInt32LE(54, 10);
  output.writeUInt32LE(40, 14);
  output.writeInt32LE(width, 18);
  output.writeInt32LE(height, 22);
  output.writeUInt16LE(1, 26);
  output.writeUInt16LE(24, 28);
  return output;
}
