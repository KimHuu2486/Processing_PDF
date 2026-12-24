import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { readPages } from "../shared/readPages";
import { routeOption } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import type { PageSize } from "../shared/usePageSize";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import { addMargins, fitOnPaper } from "./fit";
import type { PageSizeMessages } from "./operation";
import step, { marginSettings, MODES, paperSettings, type PageSizeSettings } from "./step";
import tool from "./tool";

export default function PageSizeTool() {
  const { t, locale } = useI18n<PageSizeMessages>();
  const [settings, setSettings] = useState<PageSizeSettings>(() => ({
    ...step.initial(t, locale),
    mode: routeOption("mode", MODES),
  }));
  const change = (next: Partial<PageSizeSettings>) => setSettings((current) => ({ ...current, ...next }));
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const files = usePdfFiles(() => {
    setPreviewPage(1);
    change({ pages: "" });
  });
  const { source, isSeveral } = files;
  const isPaper = settings.mode === "paper";
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", step.output(settings).suffix));
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: name.fileName });
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = isSeveral ? undefined : readPages(settings.pages, pageCount);
  const isChanged = pageIndices === undefined || pageIndices?.includes(previewPage - 1) === true;

  function startOver() {
    files.close();
    checks.reset();
    name.reset();
    work.reset();
  }

  function place(size: PageSize) {
    if (!isChanged) return null;
    return isPaper ? fitOnPaper(size, paperSettings(settings)) : addMargins(size, marginSettings(settings));
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={isPaper ? t("page-size.submit") : t("page-size.submit-margins")}
          missing={
            pageIndices === null || checks.hasProblem ? t("core.tool.check-fields") : step.problem?.(settings, t)
          }
          onRun={() => work.run()}
          doneTitle={t(isPaper ? "page-size.done" : "page-size.margins-done", {
            count: pageIndices?.length ?? pageCount,
          })}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      {source && (
        <>
          <step.Form
            settings={settings}
            onChange={change}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
            preview={
              <PagePreview
                file={source.file}
                page={previewPage}
                pageCount={pageCount}
                onPageChange={setPreviewPage}
                help={isChanged ? undefined : t("core.preview.unchanged")}
                place={place}
              />
            }
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
