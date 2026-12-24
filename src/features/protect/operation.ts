import { MAX_PASSWORD_BYTES, preparePassword } from "../../pdf/passwordText";
import { isRestricted, type Permissions, type ProtectionAlgorithm } from "../../pdf/permissions";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type ProtectMessages = typeof import("./messages.vi").default;
export const message = messagesOf<ProtectMessages>();

/**
 * Sets, changes or limits. Passwords are used once and are never part of an
 * error, a progress report or a file name.
 */
export interface ProtectInput {
  readonly file: InputFile;
  /** Opens a file that is protected already. If it has limits, this must be the owner password. */
  readonly currentPassword?: string;
  /** Everyone who opens the new file must enter it. */
  readonly openPassword?: string;
  /** Lifts the limits. Required for limits; otherwise the open password also is the owner's. */
  readonly ownerPassword?: string;
  /** When omitted, a protected file keeps its limits and others get none. */
  readonly permissions?: Permissions;
  readonly outputName: string;
}

const PROBLEM_KEYS = {
  characters: "protect.error.password-characters",
  direction: "protect.error.password-direction",
  "too-long": "protect.error.password-length",
} as const;

/** Throws if other apps could not enter this new password. */
export function readNewPassword(password: string): { text: string; risky: boolean } {
  const prepared = preparePassword(password);
  if ("problem" in prepared) throw invalidInput(message(PROBLEM_KEYS[prepared.problem], { max: MAX_PASSWORD_BYTES }));
  return prepared;
}

/** The complete protection of the new file, or a JobError. */
export function planProtection(
  { openPassword, ownerPassword }: Pick<ProtectInput, "openPassword" | "ownerPassword">,
  permissions: Permissions,
) {
  const open = openPassword ? readNewPassword(openPassword) : undefined;
  const owner = ownerPassword ? readNewPassword(ownerPassword) : undefined;
  const limited = isRestricted(permissions);
  if (limited && (!owner || owner.text === open?.text)) throw invalidInput(message("protect.error.owner-password"));
  if (!open && !limited) throw invalidInput(message("protect.error.no-password"));
  return {
    openPassword: open?.text,
    ownerPassword: (owner ?? open)?.text ?? "",
    permissions,
    limited,
    risky: Boolean(open?.risky || owner?.risky),
  };
}

export const protectOperation = operationRef<ProtectInput>("protect", ({ openPassword, ownerPassword, permissions }) => {
  if (permissions) {
    const { printing, ...flags } = permissions;
    const names = ["copying", "modifying", "annotating", "fillingForms", "assembling"] as const;
    if (!["none", "low", "high"].includes(printing) || names.some((key) => typeof flags[key] !== "boolean")) {
      throw invalidInput(message("protect.error.permissions"));
    }
    planProtection({ openPassword, ownerPassword }, permissions);
  } else {
    if (!openPassword && !ownerPassword) throw invalidInput(message("protect.error.no-password"));
    [openPassword, ownerPassword].forEach((password) => password && readNewPassword(password));
  }
});

export interface ReadProtectionInput {
  readonly file: InputFile;
  /** To find out whether it opens the file, and as whom. */
  readonly password?: string;
}

/** Content of the JSON file that `read-protection` returns. */
export type ProtectionReport =
  | { readonly isProtected: false }
  | {
      readonly isProtected: true;
      readonly algorithm: ProtectionAlgorithm;
      readonly permissions: Permissions;
      /** False if everyone can open the file and only its use is limited. */
      readonly needsPasswordToOpen: boolean;
      /** Whose password was given. Null if it does not open the file. */
      readonly access: "owner" | "user" | null;
      /** True if the password is enough to change or remove the protection. */
      readonly canChange: boolean;
    };

export const readProtectionOperation = operationRef<ReadProtectionInput>("read-protection", () => {});
