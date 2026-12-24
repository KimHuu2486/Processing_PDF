import { useEffect, useMemo, useState } from "react";

import { useLocalOnly } from "../../app/localOnly";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { serverTransport } from "../../platform/instance";
import { formatBytes, formatPercent } from "../../ui/lib/format";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone, routeParam } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import type { CompressMessages } from "./operation";
import step, { CompressForm, type CompressSettings, fitsServer, LEVELS } from "./step";
import tool from "./tool";

export default function CompressTool() {
  const { t, locale } = useI18n<CompressMessages>();
  const [chosen, setChosen] = useState<CompressSettings>(() => ({
    level: routeOptionOrNone("mode", LEVELS) ?? "balanced",
    useServer: false,
    forWeb: routeParam("web") === "1",
  }));
  const change = (next: Partial<CompressSettings>) => setChosen((current) => ({ ...current, ...next }));
  const checks = useFieldChecks();
  const files = usePdfFiles();
  const { items, source, isSeveral } = files;
  const isSmallEnough = items.every(fitsServer);
  const canUpload = useLocalOnly() === "off" && serverTransport.isConfigured && source !== null && isSmallEnough;
  const { level } = chosen;
  const forWeb = canUpload && chosen.forWeb;
  const useServer = canUpload && chosen.useServer && !forWeb;
  const settings = useMemo(() => ({ level, useServer, forWeb }), [level, useServer, forWeb]);
  const onServer = forWeb || useServer;

  const name = useOutputName(suffixedFileName(source?.file.name ?? "", step.output(settings).suffix));
  const work = useStepJob(step, { tool, files: items, settings, outputName: name.fileName });
  const { job, batch } = work;

  // The server may start while the user looks at the other settings.
  useEffect(() => (onServer ? serverTransport.prewarm() : undefined), [onServer]);

  function startOver() {
    files.close();
    change({ useServer: false, forWeb: false });
    name.reset();
    work.reset();
  }

  function savingOf(before: number, after: number) {
    if (after >= before) return t("compress.unchanged");
    return t("compress.done", {
      before: formatBytes(before, locale),
      after: formatBytes(after, locale),
      saving: formatPercent(Math.max(1, Math.floor((1 - after / before) * 100)), locale),
    });
  }
  const sum = (sizes: readonly { size: number }[]) => sizes.reduce((total, { size }) => total + size, 0);
  const before = source?.file.size ?? 0;

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t(forWeb ? "compress.web-submit" : "compress.submit")}
          onRun={() => work.run()}
          doneTitle={savingOf(before, job.files[0]?.size ?? before)}
          batchTitle={forWeb ? undefined : savingOf(sum(items.map(({ file }) => file)), sum(batch.files))}
          note={onServer ? t("core.server.deleted") : undefined}
          onUseBrowser={
            useServer
              ? () => {
                  change({ useServer: false });
                  work.run({ useServer: false });
                }
              : undefined
          }
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} />
      {source && (
        <>
          {isSeveral && onServer && <p className="text-sm text-text-2">{t("core.batch.server")}</p>}
          <CompressForm
            settings={settings}
            onChange={change}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
            isSmallEnough={isSmallEnough}
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
