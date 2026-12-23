import { useEffect, useState } from "react";

import { useLocalOnly } from "../../app/localOnly";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { serverTransport } from "../../platform/instance";
import type { Execution } from "../../platform/runner";
import { formatBytes, formatPercent } from "../../ui/lib/format";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone, routeParam } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { SERVER_MAX_MB } from "../shared/useServerSource";
import { useToolJob } from "../shared/useToolJob";
import { compressOperation, type CompressInput, type CompressMessages } from "./operation";
import { compressOnServer, SERVER_MAX_PAGES } from "./serverOperation";
import tool from "./tool";

const execution: Execution<CompressInput> = {
  kind: "hybrid",
  local: compressOperation,
  server: compressOnServer,
  prefer: ({ forWeb, useServer }) => (forWeb || useServer ? "server" : "local"),
};

/** From the least to the most loss. */
const LEVELS = ["lossless", "light", "balanced", "strong"] as const satisfies readonly CompressInput["level"][];

export default function CompressTool() {
  const { t, locale } = useI18n<CompressMessages>();
  const [level, setLevel] = useState<CompressInput["level"]>(() => routeOptionOrNone("mode", LEVELS) ?? "balanced");
  const { source, admission, close } = usePdfSource();
  const [wantsServer, setWantsServer] = useState(false);
  const [wantsWeb, setWantsWeb] = useState(() => routeParam("web") === "1");
  const hasServer = useLocalOnly() === "off" && serverTransport.isConfigured;
  const fitsServer =
    source !== null && source.file.size <= SERVER_MAX_MB * 1024 * 1024 && source.pageCount <= SERVER_MAX_PAGES;
  const forWeb = hasServer && fitsServer && wantsWeb;
  const useServer = hasServer && fitsServer && wantsServer && !forWeb;
  const onServer = forWeb || useServer;

  const name = useOutputName(suffixedFileName(source?.file.name ?? "", forWeb ? "_web" : "_compressed"));
  const job = useToolJob(execution, { changes: [source, level, useServer, forWeb, name.fileName] });

  // The server may start while the user looks at the other settings.
  useEffect(() => (onServer ? serverTransport.prewarm() : undefined), [onServer]);

  function run(place: { useServer: boolean; forWeb: boolean }) {
    if (source) job.run({ file: toInputFile(source), level, outputName: name.fileName, ...place });
  }

  function runHere() {
    setWantsServer(false);
    run({ useServer: false, forWeb: false });
  }

  function startOver() {
    close();
    setWantsServer(false);
    setWantsWeb(false);
    name.reset();
    job.reset();
  }

  function doneTitle() {
    const before = source?.file.size ?? 0;
    const after = job.files[0]?.size ?? before;
    if (after >= before) return t("compress.unchanged");
    return t("compress.done", {
      before: formatBytes(before, locale),
      after: formatBytes(after, locale),
      saving: formatPercent(Math.max(1, Math.floor((1 - after / before) * 100)), locale),
    });
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t(forWeb ? "compress.web-submit" : "compress.submit")}
          onRun={() => run({ useServer, forWeb })}
          doneTitle={doneTitle()}
          note={onServer ? t("core.server.deleted") : undefined}
          onUseBrowser={useServer ? runHere : undefined}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={job.isProcessing} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          {!forWeb && (
            <div className="grid gap-2">
              <Segmented
                label={t("compress.level")}
                value={level}
                onChange={setLevel}
                isDisabled={job.isProcessing}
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
                  onChange={setWantsServer}
                  isDisabled={job.isProcessing || !fitsServer}
                />
              )}
              <Checkbox
                label={t("compress.web")}
                help={t("compress.web-help")}
                isSelected={forWeb}
                onChange={setWantsWeb}
                isDisabled={job.isProcessing || !fitsServer}
              />
              {!fitsServer && (
                <p className="text-sm text-text-2">
                  {t("compress.server-limit", { size: SERVER_MAX_MB, pages: SERVER_MAX_PAGES })}
                </p>
              )}
            </div>
          )}
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
