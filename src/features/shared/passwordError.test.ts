import { describe, expect, it } from "vitest";

import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { idleJob } from "../../test/job";
import type { ToolJob } from "./useToolJob";
import { splitPasswordError } from "./passwordError";

const failed = (key: "core.error.password-wrong" | "core.error.owner-password-needed" | "core.error.corrupt-pdf") =>
  idleJob({ status: "error", error: new JobError("encrypted-pdf", { message: coreMessage(key) }).info }) as unknown as ToolJob;

describe("splitPasswordError", () => {
  it("gives a problem with the password to the field, which leaves the button ready", () => {
    for (const key of ["core.error.password-wrong", "core.error.owner-password-needed"] as const) {
      const { job, passwordError } = splitPasswordError(failed(key));
      expect(passwordError?.key).toBe(key);
      expect(job).toMatchObject({ status: "idle", error: null });
    }
  });

  it("leaves other problems to the action area", () => {
    const { job, passwordError } = splitPasswordError(failed("core.error.corrupt-pdf"));
    expect(passwordError).toBeUndefined();
    expect(job.status).toBe("error");
  });
});
