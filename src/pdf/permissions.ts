/** What a protected file allows people who are not its owner to do. Free of PDF engines. */

export type ProtectionAlgorithm = "RC4" | "AES-128" | "AES-256";

/**
 * Every entry is a request to the reading app, not a lock: whoever can open
 * the file has the key to all of its content, and an app may ignore the
 * limits. Reading aloud for accessibility is always allowed, as PDF 2.0 requires.
 */
export interface Permissions {
  /** "low" asks for a quality that is not good enough for a new clean copy. */
  readonly printing: "none" | "low" | "high";
  /** Select and copy text and images. */
  readonly copying: boolean;
  /** Change page content. */
  readonly modifying: boolean;
  /** Add notes, and also fill in forms. */
  readonly annotating: boolean;
  /** Fill in forms, even without `annotating`. */
  readonly fillingForms: boolean;
  /** Insert, remove and rotate pages, even without `modifying`. */
  readonly assembling: boolean;
}

export const ALL_PERMISSIONS: Permissions = {
  printing: "high", copying: true, modifying: true, annotating: true, fillingForms: true, assembling: true,
};

export const isRestricted = (permissions: Permissions): boolean =>
  permissions.printing !== "high" ||
  !(permissions.copying && permissions.modifying && permissions.annotating && permissions.fillingForms && permissions.assembling);
