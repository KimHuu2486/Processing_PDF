import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { toInputFile } from "../shared/inputFile";
import { shape } from "../shared/readSettings";
import { defineStep } from "../shared/step";
import { clearMetadataOperation, type ClearMetadataInput, type MetadataMessages } from "./operation";

const execution: Execution<ClearMetadataInput> = { kind: "local", local: clearMetadataOperation };

export type ClearSettings = Record<never, never>;

function Form() {
  const { t } = useI18n<MetadataMessages>();
  return <p className="text-sm text-text-2">{t("metadata.clear-help")}</p>;
}

/** Removing all details is the part of the tool that suits any file. */
export default defineStep<MetadataMessages>()({
  tool: "metadata",
  initial: (): ClearSettings => ({}),
  Form,
  execution: () => execution,
  toInput: (_, source, { outputName }) => ({ file: toInputFile(source), outputName }),
  output: () => ({ suffix: "_details", extension: ".pdf" }),
  summary: (_, t) => t("metadata.clear"),
  isSettings: shape<ClearSettings>({}),
});
