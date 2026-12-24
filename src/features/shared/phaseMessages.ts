import type { Progress } from "../../platform/job";
import { coreMessage, type Message } from "../../platform/messages";

/** What a job does when its operation says nothing more exact. */
export const PHASE_MESSAGES: Record<Progress["phase"], Message> = {
  waking: coreMessage("core.job.waking"),
  queued: coreMessage("core.job.queued"),
  uploading: coreMessage("core.job.uploading"),
  loading: coreMessage("core.job.preparing"),
  processing: coreMessage("core.job.processing"),
  saving: coreMessage("core.job.saving"),
};
