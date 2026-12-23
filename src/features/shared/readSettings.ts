/**
 * Readers for settings that come from a file or from storage. They accept only what the settings
 * form of a tool can produce, so nothing unexpected reaches an operation.
 */
export type Reader<T> = (value: unknown) => value is T;

export const oneOf =
  <T extends string>(options: readonly T[]): Reader<T> =>
  (value): value is T =>
    typeof value === "string" && (options as readonly string[]).includes(value);

export const flag: Reader<boolean> = (value) => typeof value === "boolean";

export const numberIn =
  (min: number, max: number): Reader<number> =>
  (value): value is number =>
    typeof value === "number" && value >= min && value <= max;

export const wholeNumberIn =
  (min: number, max: number): Reader<number> =>
  (value): value is number =>
    Number.isInteger(value) && numberIn(min, max)(value);

/** Text without control characters other than line breaks and tabs. */
export const textUpTo =
  (length: number): Reader<string> =>
  (value): value is string =>
    typeof value === "string" && value.length <= length && !/[^\P{Cc}\t\n\r]|\p{Cs}/u.test(value);

export const hexColor: Reader<string> = (value): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** An object with exactly these entries. */
export const shape =
  <T extends object>(readers: { readonly [K in keyof T]-?: Reader<T[K]> }): Reader<T> =>
  (value): value is T => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const names = Object.keys(readers);
    const entries = value as Record<string, unknown>;
    return (
      Object.keys(entries).length === names.length &&
      names.every((name) => Object.hasOwn(entries, name) && readers[name as keyof T](entries[name]))
    );
  };
