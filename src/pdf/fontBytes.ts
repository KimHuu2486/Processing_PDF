/** Reading and writing of font files. Whatever is not understood throws UnsafeFontError. */

/** The font cannot be reduced with certainty. */
export class UnsafeFontError extends Error {}

export function ensureFont(isTrue: boolean, what: string): asserts isTrue {
  if (!isTrue) throw new UnsafeFontError(what);
}

export class FontReader {
  private readonly view: DataView;
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  private at<T>(read: () => T): T {
    try {
      return read();
    } catch {
      throw new UnsafeFontError("font data ends early");
    }
  }
  u8 = (offset: number) => this.at(() => this.view.getUint8(offset));
  u16 = (offset: number) => this.at(() => this.view.getUint16(offset));
  i16 = (offset: number) => this.at(() => this.view.getInt16(offset));
  u32 = (offset: number) => this.at(() => this.view.getUint32(offset));
  slice(start: number, end: number): Uint8Array {
    ensureFont(start >= 0 && start <= end && end <= this.bytes.length, "font data ends early");
    return this.bytes.subarray(start, end);
  }
}

export const u16 = (value: number) => [(value >> 8) & 255, value & 255];
export const u32 = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];

export function concat(parts: readonly ArrayLike<number>[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

export const latin1 = (bytes: Uint8Array): string => {
  let text = "";
  for (let index = 0; index < bytes.length; index += 8192) text += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return text;
};
export const latin1Bytes = (text: string): Uint8Array => Uint8Array.from(text, (character) => character.charCodeAt(0) & 255);
