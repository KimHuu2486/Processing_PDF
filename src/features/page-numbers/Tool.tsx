import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { routeOption } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { mmToPoints } from "../shared/units";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { PAGE_FONT, usePageFont } from "../shared/usePageFont";
import type { PageSize } from "../shared/usePageSize";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import { layOutEdgeTexts } from "./edgeLayout";
import type { PageNumbersMessages } from "./operation";
import { edgesOf, isInRange, type Settings } from "./settings";
import step, { MODES } from "./step";
import { localDate } from "./tokens";
import tool from "./tool";

export default function PageNumbersTool() {
  const { t, locale } = useI18n<PageNumbersMessages>();
  const start = (): Settings => ({ ...step.initial(t, locale), date: localDate() });
  const [settings, setSettings] = useState(() => ({ ...start(), mode: routeOption("mode", MODES) }));
  const change = (next: Partial<Settings>) => setSettings((current) => ({ ...current, ...next }));
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const widthOf = usePageFont();
  const files = usePdfFiles(({ pageCount }) => {
    change({ range: { start: 1, end: pageCount } });
    setPreviewPage(1);
  });
  const { source, isSeveral } = files;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_numbered"));
  const work = useStepJob(step, {
    tool,
    files: files.items,
    settings,
    outputName: name.fileName,
    changes: [locale],
  });
  const pageCount = source?.pageCount ?? 1;
  const range = isSeveral ? { start: 1, end: pageCount } : settings.range;
  const shown = { ...settings, range };
  const count = range.end - range.start + 1;
  const isNumbering = settings.mode === "numbers";

  function missing() {
    if (count < 1) return t("core.error.page-range", { count: pageCount });
    if (checks.hasProblem) return t("page-numbers.error.settings");
    return step.problem?.(shown, t);
  }

  function startOver() {
    files.close();
    setSettings({ ...start(), mode: settings.mode });
    checks.reset();
    name.reset();
    work.reset();
  }

  const drawTexts = (size: PageSize) =>
    layOutEdgeTexts(size, edgesOf(shown, previewPage, pageCount, locale), widthOf, {
      fontSize: settings.fontSize,
      margin: mmToPoints(settings.marginMm),
      mirrored: settings.facingPages && previewPage % 2 === 0,
    })?.map((line) => (
      <text
        key={`${line.x} ${line.y}`}
        x={line.x}
        y={size.height - line.y}
        fontSize={line.size}
        fontFamily={`"${PAGE_FONT}", sans-serif`}
        fill="#1f1f24"
      >
        {line.text}
      </text>
    ));

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={isNumbering ? t("page-numbers.submit") : t("page-numbers.submit-header-footer")}
          missing={missing()}
          onRun={() => work.run()}
          doneTitle={t(isNumbering ? "page-numbers.done" : "page-numbers.header-footer-done", { count })}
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
                help={isInRange(shown, previewPage) ? undefined : t("core.preview.unchanged")}
                over={drawTexts}
              />
            }
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
