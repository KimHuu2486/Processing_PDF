import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import type { CropMargins } from "../../pdf/types";
import { MIN_CROP_SIZE_POINTS } from "../../pdf/validation";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { EditorLayout } from "../../ui/layouts/EditorLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { useElementSize } from "../../ui/lib/useElementSize";
import { Button } from "../../ui/primitives/Button";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PageThumbnails } from "../shared/PageThumbnails";
import { PdfPageCanvas } from "../shared/pdfPreview";
import { StartOverDialog } from "../shared/StartOverDialog";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { mmToPoints, pointsToMm } from "../shared/units";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useHistory } from "../shared/useHistory";
import { useMainFocus } from "../shared/useMainFocus";
import { useOutputName } from "../shared/useOutputName";
import { usePageSize } from "../shared/usePageSize";
import { usePdfDocument } from "../shared/usePdfDocument";
import { usePdfSource } from "../shared/usePdfSource";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { useToolJob } from "../shared/useToolJob";
import { CropFrame } from "./CropFrame";
import { clampCropMargins } from "./cropMath";
import { cropOperation, type CropInput, type CropMessages } from "./operation";
import tool from "./tool";

const execution: Execution<CropInput> = { kind: "local", local: cropOperation };

const WHOLE_PAGE: CropMargins = { left: 0, top: 0, right: 0, bottom: 0 };
const A4 = { width: 595.28, height: 841.89 };
/** Page width at 100%, unless the screen is narrower. */
const PAGE_WIDTH = 620;
/** Keeps the corner handles inside the canvas. */
const CANVAS_PADDING = 24;
const SIDES = [
  { side: "top", opposite: "bottom", dimension: "height" },
  { side: "right", opposite: "left", dimension: "width" },
  { side: "bottom", opposite: "top", dimension: "height" },
  { side: "left", opposite: "right", dimension: "width" },
] as const;

export default function CropTool() {
  const { t, text } = useI18n<CropMessages>();
  const strings = useStrings();
  const [page, setPage] = useState(1);
  const [scope, setScope] = useState<"page" | "all">("page");
  const history = useHistory(WHOLE_PAGE);
  const crop = history.present;
  const [zoom, setZoom] = useState(100);
  const [isAsking, setAsking] = useState(false);
  const [measure, space] = useElementSize();
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(() => {
    setPage(1);
    setScope("page");
    history.reset(WHOLE_PAGE);
    setZoom(100);
  });
  const preview = usePdfDocument(source?.file ?? null);
  const size = usePageSize(preview.document, page) ?? A4;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_cropped"));
  const isCropped = Object.values(crop).some((margin) => margin > 0);
  const job = useToolJob(execution, {
    changes: [crop, scope, scope === "page" ? page : 0, name.fileName],
    hasEdits: isCropped,
  });
  const isLocked = job.isProcessing;
  useMainFocus(source);

  const minimum = {
    width: Math.min(0.9, MIN_CROP_SIZE_POINTS / size.width),
    height: Math.min(0.9, MIN_CROP_SIZE_POINTS / size.height),
  };

  function startOver() {
    close();
    checks.reset();
    name.reset();
    job.reset();
  }

  function resetFrame() {
    history.change(WHOLE_PAGE);
    checks.reset();
  }

  function step(move: () => void) {
    // What was typed belongs to the frame before the step.
    checks.reset();
    move();
  }

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu([], () => (job.isUnsaved ? setAsking(true) : startOver()));

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <div className="grid min-w-0 gap-4">
          <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
          <p className="text-sm text-text-2">{t("crop.warning")}</p>
        </div>
      </ToolPage>
    );
  }

  const missing = checks.hasProblem
    ? t("crop.check-fields")
    : isCropped
      ? undefined
      : t("crop.missing-frame");
  const width = Math.floor(
    (Math.min(space.width - 2 * CANVAS_PADDING, PAGE_WIDTH) * zoom) / 100,
  );

  return (
    <>
      <CaughtDrops />
      <EditorLayout
        header={
          <ToolHeader
            {...header}
            documentName={source.file.name}
            menu={menu}
            history={{
              canUndo: history.canUndo && !isLocked,
              canRedo: history.canRedo && !isLocked,
              onUndo: () => step(history.undo),
              onRedo: () => step(history.redo),
            }}
          />
        }
        thumbnails={
          <PageThumbnails
            document={preview.document}
            pageCount={source.pageCount}
            current={page}
            onSelect={(next) => !isLocked && setPage(next)}
          />
        }
        page={{
          current: page,
          count: source.pageCount,
          onChange: (next) => !isLocked && setPage(next),
        }}
        zoom={{
          percent: zoom,
          onZoomIn: () => setZoom((old) => Math.min(200, old + 25)),
          onZoomOut: () => setZoom((old) => Math.max(50, old - 25)),
        }}
        settings={{
          title: strings.options,
          content: (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1">
                {SIDES.map(({ side, opposite, dimension }) => {
                  const length = size[dimension];
                  const available = length * (1 - crop[opposite] - minimum[dimension]);
                  const max = Math.floor(pointsToMm(Math.max(0, available)) * 10) / 10;
                  return (
                    <NumberField
                      key={side}
                      label={t(`crop.${side}`)}
                      value={Math.min(max, pointsToMm(crop[side] * length))}
                      max={max}
                      isDisabled={isLocked}
                      onChange={(value) =>
                        history.change(
                          clampCropMargins(
                            { ...crop, [side]: mmToPoints(value) / length },
                            minimum.width,
                            minimum.height,
                          ),
                          side,
                        )
                      }
                      onTypedChange={checks.watch(side)}
                    />
                  );
                })}
              </div>
              <div>
                <Button onPress={resetFrame} isDisabled={!isCropped || isLocked}>
                  {t("crop.reset-frame")}
                </Button>
              </div>
              <Segmented
                label={t("crop.scope")}
                value={scope}
                onChange={setScope}
                isDisabled={isLocked}
                options={[
                  { id: "page", label: t("crop.scope-page") },
                  { id: "all", label: t("crop.scope-all") },
                ]}
              />
              <OutputNameField name={name} isDisabled={isLocked} />
              <p className="text-sm text-text-2">{t("crop.warning")}</p>
            </>
          ),
        }}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("crop.submit")}
            missing={missing}
            onRun={() =>
              job.run({
                file: toInputFile(source),
                pageIndices:
                  scope === "all"
                    ? Array.from({ length: source.pageCount }, (_, index) => index)
                    : [page - 1],
                crop,
                outputName: name.fileName,
              })
            }
            doneTitle={t("crop.done", { count: scope === "all" ? source.pageCount : 1 })}
            note={t("crop.warning")}
            onStartOver={startOver}
          />
        }
      >
        {/* Measures the visible width, which zooming must not change. */}
        <div ref={measure} className="h-0" />
        <div
          className="flex min-h-full w-full"
          style={{ minWidth: width + 2 * CANVAS_PADDING, paddingBlock: CANVAS_PADDING }}
        >
          {preview.error ? (
            <StatusLine tone="error" text={text(preview.error)} className="m-4 self-start" />
          ) : (
            <div
              className="relative m-auto shrink-0 bg-white ring-1 ring-border"
              style={{ width, aspectRatio: size.width / size.height }}
            >
              {preview.document && (
                <PdfPageCanvas
                  document={preview.document}
                  pageNumber={page}
                  maxWidth={width}
                  className="size-full! shadow-none"
                />
              )}
              <CropFrame crop={crop} onChange={history.change} minimum={minimum} isDisabled={isLocked} />
            </div>
          )}
        </div>
      </EditorLayout>
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={startOver} />
    </>
  );
}
