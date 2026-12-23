import type { ToolManifest } from "../../platform/tool";
import type { ToolAction } from "../../ui/action/ActionBar";
import { BatchAction } from "./BatchAction";
import { JobAction } from "./JobAction";
import type { StepJob } from "./useStepJob";

export interface StepActionProps {
  tool: Pick<ToolManifest, "id">;
  work: StepJob;
  label: string;
  missing?: string;
  onRun: () => void;
  /** The result of one file. */
  doneTitle: string;
  /** The result of several files, when there is more to say than their number. */
  batchTitle?: string;
  note?: string;
  remedy?: ToolAction;
  onUseBrowser?: () => void;
  onStartOver: () => void;
}

/** The action area of a tool that takes one file or several. */
export function StepAction({ work, batchTitle, doneTitle, remedy, onUseBrowser, ...shared }: StepActionProps) {
  return work.isSeveral ? (
    <BatchAction {...shared} batch={work.batch} doneTitle={batchTitle} />
  ) : (
    <JobAction {...shared} job={work.job} doneTitle={doneTitle} remedy={remedy} onUseBrowser={onUseBrowser} />
  );
}
