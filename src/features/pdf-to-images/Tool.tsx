import { useEffect, useState } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { PageChoiceField } from "../shared/PageChoiceField";
import { routeOptionOrNone } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { usePageChoice } from "../shared/usePageChoice";
import { usePdfSource } from "../shared/usePdfSource";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useToolJob } from "../shared/useToolJob";
import { canSaveWebp } from "./canSaveWebp";
import { extractImagesOperation } from "./extractImages";
import { pdfToImagesOperation, type PdfToImagesInput, type PdfToImagesMessages } from "./operation";
import tool from "./tool";

const MODES = ["pages", "embedded"] as const;
type Mode = (typeof MODES)[number];
const FORMATS = ["jpg", "png", "webp"] as const satisfies readonly PdfToImagesInput["format"][];

/** Extracting takes the same input and ignores the format. */
const executions: Record<Mode, Execution<PdfToImagesInput>> = {
  pages: { kind: "local", local: pdfToImagesOperation },
  embedded: { kind: "local", local: extractImagesOperation },
};
const RESOLUTIONS = { screen: 96, standard: 150, print: 300 } as const;
const QUALITIES = { small: 0.7, standard: 0.9, best: 1 } as const;
type Resolution = keyof typeof RESOLUTIONS;
type Quality = keyof typeof QUALITIES;

const keysOf = <K extends string>(choices: Record<K, number>) => Object.keys(choices) as K[];

export default function PdfToImagesTool() {
  const { t } = useI18n<PdfToImagesMessages>();
  const [mode, setMode] = useState<Mode>(() => routeOptionOrNone("mode", MODES) ?? "pages");
  const [format, setFormat] = useState<PdfToImagesInput["format"]>(() => routeOptionOrNone("format", FORMATS) ?? "jpg");
  const [resolution, setResolution] = useState<Resolution>("standard");
  const [quality, setQuality] = useState<Quality>("standard");
  const [hasWebp, setHasWebp] = useState(true);
  const { source, admission, close } = usePdfSource();
  const pageCount = source?.pageCount ?? 0;
  const pages = usePageChoice(pageCount);
  usePreparedOperations(executions);
  const job = useToolJob(executions[mode], {
    changes: [source, mode, format, resolution, quality, pages.text],
    canReturnSeveral: true,
  });
  const isLocked = job.isProcessing;

  useEffect(() => {
    let isCurrent = true;
    void canSaveWebp().then((isPossible) => {
      if (!isCurrent || isPossible) return;
      setHasWebp(false);
      setFormat((current) => (current === "webp" ? "jpg" : current));
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  function startOver() {
    close();
    pages.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t(`pdf-to-images.submit.${mode}`)}
          missing={pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() =>
            source &&
            job.run({
              file: toInputFile(source),
              pages: pages.pages,
              format,
              dpi: RESOLUTIONS[resolution],
              quality: QUALITIES[quality],
            })
          }
          doneTitle={t(`pdf-to-images.done.${mode}`, { count: job.files.length })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <SettingsForm
          more={
            <>
              <PageChoiceField choice={pages} pageCount={pageCount} isDisabled={isLocked} />
              {mode === "pages" && format !== "png" && (
                <Segmented
                  label={t("pdf-to-images.quality")}
                  value={quality}
                  onChange={setQuality}
                  isDisabled={isLocked}
                  options={keysOf(QUALITIES).map((id) => ({ id, label: t(`pdf-to-images.quality.${id}`) }))}
                />
              )}
            </>
          }
        >
          <Segmented
            label={t("pdf-to-images.mode")}
            value={mode}
            onChange={setMode}
            isDisabled={isLocked}
            options={MODES.map((id) => ({ id, label: t(`pdf-to-images.mode.${id}`) }))}
          />
          {mode === "pages" ? (
            <>
              <div className="grid gap-2">
                <Segmented
                  label={t("pdf-to-images.format")}
                  value={format}
                  onChange={setFormat}
                  isDisabled={isLocked}
                  options={FORMATS.filter((id) => hasWebp || id !== "webp").map((id) => ({
                    id,
                    label: t(`pdf-to-images.format.${id}`),
                  }))}
                />
                <p role="status" className="text-sm text-text-2">
                  {t(`pdf-to-images.help.${format}`)}
                </p>
              </div>
              <Select
                label={t("pdf-to-images.resolution")}
                value={resolution}
                onChange={setResolution}
                isDisabled={isLocked}
                options={keysOf(RESOLUTIONS).map((id) => ({
                  id,
                  label: t(`pdf-to-images.resolution.${id}`, { dpi: RESOLUTIONS[id] }),
                }))}
              />
            </>
          ) : (
            <p role="status" className="text-sm text-text-2">
              {t("pdf-to-images.help.embedded")}
            </p>
          )}
        </SettingsForm>
      )}
    </ToolPage>
  );
}
