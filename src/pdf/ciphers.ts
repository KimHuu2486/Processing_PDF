/**
 * Ciphers of older PDF files, which Web Crypto does not offer or only offers
 * asynchronously. Used for reading only: files are written with AES-256.
 */

const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const SINES = Int32Array.from({ length: 64 }, (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 2 ** 32) | 0);

export function md5(...parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const padded = new Uint8Array(((length + 8) >> 6) * 64 + 64);
  let offset = 0;
  for (const part of parts) {
    padded.set(part, offset);
    offset += part.length;
  }
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, length << 3, true);
  view.setUint32(padded.length - 4, length >>> 29, true);
  const state = Int32Array.of(0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476);
  for (let block = 0; block < padded.length; block += 64) {
    let [a, b, c, d] = state;
    for (let step = 0; step < 64; step += 1) {
      const round = step >> 4;
      let mixed: number;
      let word: number;
      if (round === 0) [mixed, word] = [(b & c) | (~b & d), step];
      else if (round === 1) [mixed, word] = [(d & b) | (~d & c), (5 * step + 1) % 16];
      else if (round === 2) [mixed, word] = [b ^ c ^ d, (3 * step + 5) % 16];
      else [mixed, word] = [c ^ (b | ~d), (7 * step) % 16];
      const sum = (a + mixed + SINES[step] + view.getInt32(block + 4 * word, true)) | 0;
      const shift = SHIFTS[4 * round + (step % 4)];
      [a, d, c, b] = [d, c, b, (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0];
    }
    state[0] += a;
    state[1] += b;
    state[2] += c;
    state[3] += d;
  }
  const digest = new Uint8Array(16);
  const output = new DataView(digest.buffer);
  state.forEach((value, index) => output.setInt32(4 * index, value, true));
  return digest;
}

/** The same operation encrypts and decrypts. */
export function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const state = Uint8Array.from({ length: 256 }, (_, index) => index);
  for (let i = 0, j = 0; i < 256; i += 1) {
    j = (j + state[i] + key[i % key.length]) & 255;
    [state[i], state[j]] = [state[j], state[i]];
  }
  const output = new Uint8Array(data.length);
  for (let index = 0, i = 0, j = 0; index < data.length; index += 1) {
    i = (i + 1) & 255;
    const value = state[i];
    j = (j + value) & 255;
    state[i] = state[j];
    state[j] = value;
    output[index] = data[index] ^ state[(state[i] + value) & 255];
  }
  return output;
}

// --- AES ----------------------------------------------------------------------

const double = (value: number) => ((value << 1) ^ (value & 0x80 ? 0x11b : 0)) & 255;
const SBOX = new Uint8Array(256);
const INVERSE_SBOX = new Uint8Array(256);
/** One column of the inverse cipher: substitution and column mixing in one lookup. */
const COLUMNS = new Uint32Array(256);

for (let step = 0, value = 1, inverse = 1; step < 255; step += 1) {
  // `value` runs through the powers of 3 and `inverse` through those of 1/3.
  const spread = inverse ^ (inverse << 1) ^ (inverse << 2) ^ (inverse << 3) ^ (inverse << 4);
  SBOX[value] = (spread ^ (spread >> 8) ^ 0x63) & 255;
  value ^= double(value);
  inverse ^= inverse << 1;
  inverse ^= inverse << 2;
  inverse ^= inverse << 4;
  inverse &= 255;
  if (inverse & 0x80) inverse ^= 0x09;
}
SBOX[0] = 0x63;
SBOX.forEach((value, index) => {
  INVERSE_SBOX[value] = index;
});
INVERSE_SBOX.forEach((value, index) => {
  const [two, four] = [double(value), double(double(value))];
  const eight = double(four);
  COLUMNS[index] = (((eight ^ four ^ two) << 24) | ((eight ^ value) << 16) | ((eight ^ four ^ value) << 8) | (eight ^ two ^ value)) >>> 0;
});

const turn = (word: number, bits: number) => (word >>> bits) | (word << (32 - bits));
const mixColumn = (word: number) =>
  COLUMNS[SBOX[word >>> 24]] ^ turn(COLUMNS[SBOX[(word >>> 16) & 255]], 8) ^
  turn(COLUMNS[SBOX[(word >>> 8) & 255]], 16) ^ turn(COLUMNS[SBOX[word & 255]], 24);

function decryptionKeys(key: Uint8Array): Uint32Array {
  const size = key.length / 4;
  const rounds = size + 6;
  const words = new Uint32Array(4 * (rounds + 1));
  const view = new DataView(key.buffer, key.byteOffset, key.length);
  const substitute = (word: number) =>
    (SBOX[word >>> 24] << 24) | (SBOX[(word >>> 16) & 255] << 16) | (SBOX[(word >>> 8) & 255] << 8) | SBOX[word & 255];
  for (let index = 0, constant = 1; index < words.length; index += 1) {
    if (index < size) {
      words[index] = view.getUint32(4 * index);
      continue;
    }
    let word = words[index - 1];
    if (index % size === 0) {
      word = substitute(turn(word, 24)) ^ (constant << 24);
      constant = double(constant);
    } else if (size > 6 && index % size === 4) word = substitute(word);
    words[index] = words[index - size] ^ word;
  }
  const keys = new Uint32Array(words.length);
  for (let round = 0; round <= rounds; round += 1) {
    for (let column = 0; column < 4; column += 1) {
      const word = words[4 * (rounds - round) + column];
      keys[4 * round + column] = round === 0 || round === rounds ? word : mixColumn(word);
    }
  }
  return keys;
}

/** AES-CBC for keys of 16 or 32 bytes. Keeps padding and ignores an incomplete last block. */
export function aesCbcDecrypt(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Uint8Array {
  const keys = decryptionKeys(key);
  const last = keys.length - 4;
  const length = data.length - (data.length % 16);
  const input = new DataView(data.buffer, data.byteOffset, data.length);
  const output = new Uint8Array(length);
  const result = new DataView(output.buffer);
  const start = new DataView(iv.buffer, iv.byteOffset, 16);
  const previous = [0, 4, 8, 12].map((offset) => start.getInt32(offset));
  for (let block = 0; block < length; block += 16) {
    let s0 = input.getInt32(block) ^ keys[0];
    let s1 = input.getInt32(block + 4) ^ keys[1];
    let s2 = input.getInt32(block + 8) ^ keys[2];
    let s3 = input.getInt32(block + 12) ^ keys[3];
    for (let at = 4; at < last; at += 4) {
      const column = (a: number, b: number, c: number, d: number, round: number) =>
        COLUMNS[a >>> 24] ^ turn(COLUMNS[(b >>> 16) & 255], 8) ^ turn(COLUMNS[(c >>> 8) & 255], 16) ^ turn(COLUMNS[d & 255], 24) ^ round;
      const t0 = column(s0, s3, s2, s1, keys[at]);
      const t1 = column(s1, s0, s3, s2, keys[at + 1]);
      const t2 = column(s2, s1, s0, s3, keys[at + 2]);
      s3 = column(s3, s2, s1, s0, keys[at + 3]);
      s0 = t0;
      s1 = t1;
      s2 = t2;
    }
    const final = (a: number, b: number, c: number, d: number, round: number) =>
      ((INVERSE_SBOX[a >>> 24] << 24) | (INVERSE_SBOX[(b >>> 16) & 255] << 16) | (INVERSE_SBOX[(c >>> 8) & 255] << 8) | INVERSE_SBOX[d & 255]) ^ round;
    result.setInt32(block, final(s0, s3, s2, s1, keys[last]) ^ previous[0]);
    result.setInt32(block + 4, final(s1, s0, s3, s2, keys[last + 1]) ^ previous[1]);
    result.setInt32(block + 8, final(s2, s1, s0, s3, keys[last + 2]) ^ previous[2]);
    result.setInt32(block + 12, final(s3, s2, s1, s0, keys[last + 3]) ^ previous[3]);
    for (let index = 0; index < 4; index += 1) previous[index] = input.getInt32(block + 4 * index);
  }
  return output;
}
