import type { JobErrorInfo } from "../../platform/errors";
import type { Message } from "../../platform/messages";
import type { ToolJob } from "./useToolJob";

const ABOUT_PASSWORD = new Set(["core.error.password-needed", "core.error.password-wrong", "core.error.owner-password-needed"]);

/** The file needs a password, or another one. */
export const isAboutPassword = (error: JobErrorInfo | null): boolean =>
  error !== null &&
  (ABOUT_PASSWORD.has(error.message.key) || error.server === "encrypted-pdf" || error.server === "wrong-password");

/**
 * A wrong password belongs to its field. The action area then shows the button again, as if the
 * job had not run.
 */
export function splitPasswordError(job: ToolJob): { job: ToolJob; passwordError?: Message } {
  const { error } = job;
  if (!error || !ABOUT_PASSWORD.has(error.message.key)) return { job };
  return { job: { ...job, status: "idle", error: null }, passwordError: error.message };
}
