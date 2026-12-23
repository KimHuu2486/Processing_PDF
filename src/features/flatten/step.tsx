import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { oneOf, shape } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { type FlattenInput, type FlattenMessages, flattenOperation } from "./operation";

const KINDS = ["both", "fields", "annotations"] as const;

export interface FlattenSettings {
  kind: (typeof KINDS)[number];
}

const execution: Execution<FlattenInput> = { kind: "local", local: flattenOperation };

function Form({ settings, onChange, isDisabled }: StepFormProps<FlattenSettings>) {
  const { t } = useI18n<FlattenMessages>();
  return (
    <>
      <Segmented
        label={t("flatten.what")}
        value={settings.kind}
        onChange={(kind) => onChange({ kind })}
        isDisabled={isDisabled}
        options={KINDS.map((id) => ({ id, label: t(`flatten.${id}`) }))}
      />
      <p className="text-sm text-text-2">{t("flatten.note")}</p>
    </>
  );
}

export default defineStep<FlattenMessages>()({
  tool: "flatten",
  initial: (): FlattenSettings => ({ kind: "both" }),
  Form,
  execution: () => execution,
  toInput: ({ kind }, { file }, { outputName }) => ({
    file: toInputFile({ file }),
    fields: kind !== "annotations",
    annotations: kind !== "fields",
    outputName,
  }),
  output: () => ({ suffix: "_flattened", extension: ".pdf" }),
  summary: ({ kind }, t) => t(`flatten.${kind}`),
  isSettings: shape<FlattenSettings>({ kind: oneOf(KINDS) }),
});
