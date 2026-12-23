/** Path below the scope and SHA-256 in base64. The page itself has the empty path. */
export type StoredFile = readonly [path: string, hash: string];

export interface Build {
  readonly id: string;
  /** The page and all code: without these the worker does not install. */
  readonly now: readonly StoredFile[];
  /** What PDF.js loads for some documents. Stored after the installation. */
  readonly later: readonly StoredFile[];
}
