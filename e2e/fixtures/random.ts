/** Seeded PRNG (mulberry32): fixtures must be reproducible. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function hex(seed: number, salt = 0): string {
  return Math.floor(random(seed * 7919 + salt)() * 0xffffffff).toString(16).padStart(8, "0").toUpperCase();
}
