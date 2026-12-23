import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import type { PageNumberPosition } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { Select } from "../../ui/primitives/Select";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PageRangeFields } from "../shared/PageRangeFields";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { mmToPoints } from "../shared/units";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { NumberPreview } from "./NumberPreview";
import {
  pageNumbersOperation,
  POSITIONS,
  type PageNumbersInput,
  type PageNumbersMessages,
} from "./operation";
import tool from "./tool";

const execution: Execution<PageNumbersInput> = { kind: "local", local: pageNumbersOperation };

const DEFAULTS = {
  startNumber: 1,
  position: "bottom-center" as PageNumberPosition,
  fontSize: 12,
  marginMm: 8.5,
};

export default function PageNumbersTool() {
  const { t } = useI18n<PageNumbersMessages>();
  const [range, setRange] = useState({ start: 1, end: 1 });
  const [settings, setSettings] = useState(DEFAULTS);
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(({ pageCount }) => {
    setRange({ start: 1, end: pageCount });
    setSettings(DEFAULTS);
    setPreviewPage(1);
  });
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_numbered"));
  const job = useToolJob(execution, { changes: [source, range, settings, name.fileName] });
  const { startNumber, position, fontSize, marginMm } = settings;
  const { start, end } = range;
  const margin = mmToPoints(marginMm);
  const change = (next: Partial<typeof DEFAULTS>) => setSettings({ ...settings, ...next });
  const isNumbered = previewPage >= start && previewPage <= end;

  function missing() {
    if (!source) return undefined;
    if (start > end) return t("core.error.page-range", { count: source.pageCount });
    return checks.hasProblem ? t("page-numbers.error.settings") : undefined;
  }

  function startOver() {
    close();
    checks.reset();
    name.reset();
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
          label={t("page-numbers.submit")}
          missing={missing()}
          onRun={() =>
            source &&
            job.run({
              file: toInputFile(source),
              range,
              startNumber,
              position,
              fontSize,
              margin,
              outputName: name.fileName,
            })
          }
          doneTitle={t("page-numbers.done", { count: end - start + 1 })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={job.isProcessing} />}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={source !== null}
        />
      </div>
      {source && (
        <>
          <div className="grid min-w-0 gap-3">
            <NumberPreview
              file={source.file}
              page={previewPage}
              number={isNumbered ? startNumber + previewPage - start : null}
              position={position}
              fontSize={fontSize}
              margin={margin}
            />
            <div className="mx-auto w-full max-w-60">
              <NumberField
                label={t("page-numbers.preview-page")}
                value={previewPage}
                min={1}
                max={source.pageCount}
                allowDecimals={false}
                onChange={setPreviewPage}
                help={isNumbered ? undefined : t("page-numbers.preview-none")}
              />
            </div>
          </div>
          <PageRangeFields
            labels={{ start: t("page-numbers.from"), end: t("page-numbers.to") }}
            range={range}
            onChange={setRange}
            pageCount={source.pageCount}
            checks={checks}
            isDisabled={job.isProcessing}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <NumberField
              label={t("page-numbers.start-number")}
              value={startNumber}
              max={999_999}
              allowDecimals={false}
              isDisabled={job.isProcessing}
              onChange={(value) => change({ startNumber: value })}
              onTypedChange={checks.watch("startNumber")}
            />
            <Select
              label={t("page-numbers.position")}
              value={position}
              isDisabled={job.isProcessing}
              onChange={(value) => change({ position: value })}
              options={POSITIONS.map((id) => ({ id, label: t(`page-numbers.position.${id}`) }))}
            />
            <NumberField
              label={t("page-numbers.font-size")}
              value={fontSize}
              min={8}
              max={48}
              isDisabled={job.isProcessing}
              onChange={(value) => change({ fontSize: value })}
              onTypedChange={checks.watch("fontSize")}
            />
            <NumberField
              label={t("page-numbers.margin")}
              value={marginMm}
              max={25}
              isDisabled={job.isProcessing}
              onChange={(value) => change({ marginMm: value })}
              onTypedChange={checks.watch("margin")}
            />
          </div>
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
