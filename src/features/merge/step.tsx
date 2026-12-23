import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { oneOf, shape } from "../shared/readSettings";
import { defineStep, type StepFile, type StepFormProps } from "../shared/step";
import {
  mergeAlternateOperation,
  mergeOperation,
  type MergeAlternateInput,
  type MergeInput,
  type MergeMessages,
} from "./operation";

export const ORDERS = ["sequential", "alternate"] as const;

export interface MergeSettings {
  order: (typeof ORDERS)[number];
}

export const executions: Record<MergeSettings["order"], Execution<MergeInput | MergeAlternateInput>> = {
  sequential: { kind: "local", local: mergeOperation },
  alternate: { kind: "local", local: mergeAlternateOperation },
};

function Form({ settings: { order }, onChange, isDisabled }: StepFormProps<MergeSettings>) {
  const { t } = useI18n<MergeMessages>();
  return (
    <div className="grid gap-2">
      <Segmented
        label={t("merge.order")}
        value={order}
        onChange={(next) => onChange({ order: next })}
        isDisabled={isDisabled}
        options={ORDERS.map((id) => ({ id, label: t(`merge.order.${id}`) }))}
      />
      {order === "alternate" && <p className="text-sm text-text-2">{t("merge.alternate-help")}</p>}
    </div>
  );
}

function combine({ order }: MergeSettings, files: readonly StepFile[], outputName: string) {
  const inputs = files.map((file, index) => toInputFile(file, String(index)));
  return order === "sequential"
    ? { files: inputs, outputName }
    : { sources: inputs.map((file) => ({ file, reverse: false })), outputName };
}

export default defineStep<MergeMessages>()({
  tool: "merge",
  initial: (): MergeSettings => ({ order: "sequential" }),
  Form,
  execution: ({ order }) => executions[order],
  toInput: (settings, file, { outputName }) => combine(settings, [file], outputName),
  combine: (settings, files, { outputName }) => combine(settings, files, outputName),
  output: () => ({ suffix: "_merged", extension: ".pdf" }),
  summary: ({ order }, t) => t(`merge.order.${order}`),
  isSettings: shape<MergeSettings>({ order: oneOf(ORDERS) }),
});
