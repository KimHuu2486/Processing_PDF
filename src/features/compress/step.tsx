import { useLocalOnly } from "../../app/localOnly";
import { useI18n } from "../../platform/i18n";
import { serverTransport } from "../../platform/instance";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { flag, oneOf, shape } from "../shared/readSettings";
import { checkServerLimits, SERVER_MAX_MB } from "../shared/serverSource";
import { defineStep, type StepFormProps } from "../shared/step";
import { compressOperation, type CompressInput, type CompressMessages } from "./operation";
import { compressOnServer, SERVER_MAX_PAGES } from "./serverOperation";

/** From the least to the most loss. */
export const LEVELS = [
  "lossless",
  "light",
  "balanced",
  "strong",
] as const satisfies readonly CompressInput["level"][];

export interface CompressSettings {
  level: CompressInput["level"];
  useServer: boolean;
  /** Orders the file for viewing on the web, which only the server can do. */
  forWeb: boolean;
}

const execution: Execution<CompressInput> = {
  kind: "hybrid",
  local: compressOperation,
  server: compressOnServer,
  prefer: ({ forWeb, useServer }) => (forWeb || useServer ? "server" : "local"),
};

export function fitsServer({ file, pageCount }: { file: File; pageCount: number }): boolean {
  return file.size <= SERVER_MAX_MB * 1024 * 1024 && pageCount <= SERVER_MAX_PAGES;
}

export interface CompressFormProps extends StepFormProps<CompressSettings> {
  /** All files are small enough for the server. Not known for the files of a workflow. */
  isSmallEnough?: boolean;
}

export function CompressForm({ settings, onChange, isDisabled, isSmallEnough = true }: CompressFormProps) {
  const { t } = useI18n<CompressMessages>();
  const hasServer = useLocalOnly() === "off" && serverTransport.isConfigured;
  const { level, useServer, forWeb } = settings;
  return (
    <>
      {!forWeb && (
        <div className="grid gap-2">
          <Segmented
            label={t("compress.level")}
            value={level}
            onChange={(next) => onChange({ level: next })}
            isDisabled={isDisabled}
            options={LEVELS.map((id) => ({ id, label: t(`compress.level.${id}`) }))}
          />
          <p role="status" className="text-sm text-text-2">
            {t(`compress.help.${level}`)} {t("compress.help")}
          </p>
        </div>
      )}
      {hasServer && (
        <div className="grid gap-3">
          {!forWeb && (
            <Checkbox
              label={t("compress.server")}
              help={t("compress.server-help")}
              isSelected={useServer}
              onChange={(next) => onChange({ useServer: next })}
              isDisabled={isDisabled || !isSmallEnough}
            />
          )}
          <Checkbox
            label={t("compress.web")}
            help={t("compress.web-help")}
            isSelected={forWeb}
            onChange={(next) => onChange({ forWeb: next })}
            isDisabled={isDisabled || !isSmallEnough}
          />
          {!isSmallEnough && (
            <p className="text-sm text-text-2">
              {t("compress.server-limit", { size: SERVER_MAX_MB, pages: SERVER_MAX_PAGES })}
            </p>
          )}
        </div>
      )}
    </>
  );
}

export default defineStep<CompressMessages>()({
  tool: "compress",
  initial: (): CompressSettings => ({ level: "balanced", useServer: false, forWeb: false }),
  Form: CompressForm,
  execution: () => execution,
  needsServer: ({ useServer, forWeb }) => useServer || forWeb,
  toInput: ({ level, useServer, forWeb }, source, { outputName }) => {
    // The size of a file in a workflow is known only now.
    if (forWeb) checkServerLimits(source.file, source.pageCount, SERVER_MAX_PAGES);
    return {
      file: toInputFile(source),
      level,
      outputName,
      useServer: useServer && !forWeb && fitsServer(source),
      forWeb,
    };
  },
  output: ({ forWeb }) => ({ suffix: forWeb ? "_web" : "_compressed", extension: ".pdf" }),
  summary: ({ level, forWeb }, t) => t(forWeb ? "compress.web" : `compress.level.${level}`),
  isSettings: shape<CompressSettings>({ level: oneOf(LEVELS), useServer: flag, forWeb: flag }),
});
