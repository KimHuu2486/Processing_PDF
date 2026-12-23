import { TriangleAlert } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  Button,
  FileDropzone,
  formatBytes,
  InlineError,
  JobErrorNotice,
  JobStatus,
  ToolLayout,
} from "../../components";
import { cn } from "../../lib/cn";
import { sanitizeFileName, suffixedFileName } from "../../pdf/naming";
import type { CropMargins } from "../../pdf/types";
import { MIN_CROP_SIZE_POINTS } from "../../pdf/validation";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { toInputFile } from "../shared/inputFile";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { PdfPageCanvas } from "../shared/pdfPreview";
import { useFileAdmission } from "../shared/useFileAdmission";
import { usePdfDocument } from "../shared/usePdfDocument";
import { clampCropMargins, clampNumber } from "./cropMath";
import { cropOperation, type CropInput, type CropMessages } from "./operation";
import tool from "./tool";

const execution: Execution<CropInput> = { kind: "local", local: cropOperation };
const DEFAULT_NAME = "cropped.pdf";

type DragMode = "move" | "north-west" | "north-east" | "south-west" | "south-east";
type DragState = {
  mode: DragMode;
  startX: number;
  startY: number;
  crop: CropMargins;
};

const emptyCrop: CropMargins = {
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
};

function percent(value: number) {
  return Math.round(value * 1000) / 10;
}

export default function CropTool() {
  const { t, localized } = useI18n<CropMessages>();
  const [source, setSource] = useState<SelectedPdf | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [applyToAll, setApplyToAll] = useState(false);
  const [crop, setCrop] = useState<CropMargins>(emptyCrop);
  const [pageSize, setPageSize] = useState({ width: 612, height: 792 });
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const preview = usePdfDocument(source?.file ?? null);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    onAccepted: (loaded) => applySource(loaded[0]),
  });

  useEffect(() => {
    let cancelled = false;
    if (!preview.document) return;
    void preview.document.getPage(currentPage).then((page) => {
      if (cancelled) return;
      const viewport = page.getViewport({ scale: 1 });
      setPageSize({ width: viewport.width, height: viewport.height });
    });
    return () => {
      cancelled = true;
    };
  }, [currentPage, preview.document]);

  function applySource(next: SelectedPdf) {
    setSource(next);
    setCurrentPage(1);
    setApplyToAll(false);
    setCrop(emptyCrop);
    setOutputName(suffixedFileName(next.file.name, "_cropped"));
    setInputError(null);
    job.reset();
  }

  const minWidth = Math.min(0.9, MIN_CROP_SIZE_POINTS / Math.max(MIN_CROP_SIZE_POINTS, pageSize.width));
  const minHeight = Math.min(0.9, MIN_CROP_SIZE_POINTS / Math.max(MIN_CROP_SIZE_POINTS, pageSize.height));

  function setSafeCrop(next: CropMargins) {
    setCrop(clampCropMargins(next, minWidth, minHeight));
  }

  function updateMargin(side: keyof CropMargins, value: number) {
    setSafeCrop({
      ...crop,
      [side]: clampNumber(value / 100, 0, 0.99),
    });
  }

  const isCropped = Object.values(crop).some((margin) => margin > 0);

  function startDrag(
    event: ReactPointerEvent<HTMLElement>,
    mode: DragMode,
  ) {
    event.preventDefault();
    frameRef.current?.parentElement?.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      crop,
    };
  }

  function drag(event: ReactPointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    const container = frameRef.current?.parentElement;
    if (!active || !container) return;
    const bounds = container.getBoundingClientRect();
    const dx = (event.clientX - active.startX) / Math.max(bounds.width, 1);
    const dy = (event.clientY - active.startY) / Math.max(bounds.height, 1);
    const next = { ...active.crop };

    if (active.mode === "move") {
      const width = 1 - active.crop.left - active.crop.right;
      const height = 1 - active.crop.top - active.crop.bottom;
      next.left = clampNumber(active.crop.left + dx, 0, 1 - width);
      next.right = 1 - width - next.left;
      next.top = clampNumber(active.crop.top + dy, 0, 1 - height);
      next.bottom = 1 - height - next.top;
    } else {
      if (active.mode.endsWith("west")) next.left = active.crop.left + dx;
      if (active.mode.endsWith("east")) next.right = active.crop.right - dx;
      if (active.mode.startsWith("north")) next.top = active.crop.top + dy;
      if (active.mode.startsWith("south")) {
        next.bottom = active.crop.bottom - dy;
      }
    }
    setSafeCrop(next);
  }

  function finishDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      dragRef.current = null;
    }
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.05 : 0.01;
    const width = 1 - crop.left - crop.right;
    const height = 1 - crop.top - crop.bottom;
    let left = crop.left;
    let top = crop.top;
    if (event.key === "ArrowLeft") left -= step;
    else if (event.key === "ArrowRight") left += step;
    else if (event.key === "ArrowUp") top -= step;
    else if (event.key === "ArrowDown") top += step;
    else return;
    event.preventDefault();
    left = clampNumber(left, 0, 1 - width);
    top = clampNumber(top, 0, 1 - height);
    setCrop({
      left,
      top,
      right: 1 - width - left,
      bottom: 1 - height - top,
    });
  }

  function process() {
    if (!source) return;
    setInputError(null);
    job.run({
      file: toInputFile(source),
      pageIndices: applyToAll
        ? Array.from({ length: source.pageCount }, (_, index) => index)
        : [currentPage - 1],
      crop,
      outputName: sanitizeFileName(outputName, DEFAULT_NAME),
    });
  }

  function resetCrop() {
    setCrop(emptyCrop);
  }

  function resetAll() {
    admission.reset();
    setSource(null);
    setCurrentPage(1);
    setApplyToAll(false);
    setCrop(emptyCrop);
    setInputError(null);
    setOutputName(DEFAULT_NAME);
    job.reset();
  }

  return (
    <ToolLayout
      title={localized(tool.title)}
      description={localized(tool.description)}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={source !== null || admission.isBusy}
      notice={
        <div
          role="note"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
        >
          <TriangleAlert
            className="mt-0.5 size-5 shrink-0"
            aria-hidden="true"
          />
          <p className="text-pretty text-sm leading-6">
            <strong>{t("crop.warning-title")}</strong> {t("crop.warning")}
          </p>
        </div>
      }
    >
      <div className="space-y-6">
        {!source && (
          <FileDropzone
            accept={tool.accept}
            disabled={admission.isBusy}
            title={t("crop.drop-title")}
            onFiles={admission.addFiles}
            onError={setInputError}
          />
        )}

        {inputError && (
          <InlineError
            message={inputError}
            onDismiss={() => setInputError(null)}
          />
        )}
        {preview.error && <InlineError message={preview.error} />}
        <JobErrorNotice job={job} />
        <FileAdmissionFeedback admission={admission} />

        {source && job.status !== "done" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <section className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">
                    {source.file.name}
                  </p>
                  <p className="text-sm text-slate-500 tabular-nums">
                    {t("core.tool.pages-and-size", {
                      count: source.pageCount,
                      size: formatBytes(source.file.size),
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onPress={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    isDisabled={
                      currentPage === 1 || job.status === "processing"
                    }
                  >
                    {t("crop.previous")}
                  </Button>
                  <span className="min-w-20 text-center text-sm font-medium text-slate-700 tabular-nums">
                    {currentPage}/{source.pageCount}
                  </span>
                  <Button
                    size="sm"
                    onPress={() =>
                      setCurrentPage((page) =>
                        Math.min(source.pageCount, page + 1),
                      )
                    }
                    isDisabled={
                      currentPage === source.pageCount ||
                      job.status === "processing"
                    }
                  >
                    {t("crop.next")}
                  </Button>
                </div>
              </div>

              <div className="flex min-h-[32rem] items-center justify-center overflow-auto p-5">
                {preview.document && (
                  <div
                    className="relative inline-block leading-none"
                    onPointerMove={drag}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                  >
                    <PdfPageCanvas
                      document={preview.document}
                      pageNumber={currentPage}
                      maxWidth={620}
                    />
                    <div
                      ref={frameRef}
                      tabIndex={job.status === "processing" ? -1 : 0}
                      role="group"
                      aria-disabled={job.status === "processing"}
                      aria-label={t("crop.frame")}
                      onPointerDown={(event) => {
                        // A full-page frame cannot move, so a touch scrolls instead.
                        if (job.status !== "processing" && isCropped) {
                          startDrag(event, "move");
                        }
                      }}
                      onKeyDown={(event) => {
                        if (job.status !== "processing") {
                          moveWithKeyboard(event);
                        }
                      }}
                      className={cn(
                        "absolute z-10 cursor-move border-2 border-brand-600 bg-brand-500/10 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
                        isCropped && "touch-none",
                        job.status === "processing" &&
                          "pointer-events-none cursor-not-allowed opacity-70",
                      )}
                      style={{
                        left: `${crop.left * 100}%`,
                        top: `${crop.top * 100}%`,
                        right: `${crop.right * 100}%`,
                        bottom: `${crop.bottom * 100}%`,
                      }}
                    >
                      {(
                        [
                          ["north-west", "-left-5 -top-5 cursor-nwse-resize"],
                          ["north-east", "-right-5 -top-5 cursor-nesw-resize"],
                          ["south-west", "-bottom-5 -left-5 cursor-nesw-resize"],
                          ["south-east", "-bottom-5 -right-5 cursor-nwse-resize"],
                        ] as const
                      ).map(([mode, classes]) => (
                        <button
                          key={mode}
                          type="button"
                          disabled={job.status === "processing"}
                          aria-label={t("crop.corner", { corner: mode })}
                          className={cn(
                            "absolute flex size-11 touch-none items-center justify-center rounded-full bg-transparent",
                            classes,
                          )}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            startDrag(event, mode);
                          }}
                        >
                          <span className="size-4 rounded-full border-2 border-white bg-brand-600 shadow" />
                        </button>
                      ))}
                    </div>
                    {isCropped && (
                      <>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 bg-slate-950/45"
                          style={{ height: `${crop.top * 100}%` }}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-950/45"
                          style={{ height: `${crop.bottom * 100}%` }}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute bg-slate-950/45"
                          style={{
                            left: 0,
                            top: `${crop.top * 100}%`,
                            bottom: `${crop.bottom * 100}%`,
                            width: `${crop.left * 100}%`,
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute bg-slate-950/45"
                          style={{
                            right: 0,
                            top: `${crop.top * 100}%`,
                            bottom: `${crop.bottom * 100}%`,
                            width: `${crop.right * 100}%`,
                          }}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="min-w-0 space-y-5 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-900">
                  {t("crop.margins")}
                </h2>
                <Button
                  size="sm"
                  variant="ghost"
                  onPress={resetCrop}
                  isDisabled={job.status === "processing"}
                >
                  {t("crop.reset-frame")}
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {(["top", "right", "bottom", "left"] as const).map((side) => (
                  <label
                    key={side}
                    className="space-y-2 text-sm font-medium text-slate-700"
                  >
                    {t(`crop.${side}`)}
                    <input
                      type="number"
                      min={0}
                      max={99}
                      step={0.1}
                      value={percent(crop[side])}
                      disabled={job.status === "processing"}
                      onChange={(event) =>
                        updateMargin(side, Number(event.target.value))
                      }
                      className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                    />
                  </label>
                ))}
              </div>

              <fieldset>
                <legend className="text-sm font-semibold text-slate-900">
                  {t("crop.scope")}
                </legend>
                <div className="mt-3 space-y-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3">
                    <input
                      type="radio"
                      name="crop-scope"
                      checked={!applyToAll}
                      disabled={job.status === "processing"}
                      onChange={() => setApplyToAll(false)}
                    />
                    {t("crop.scope-page", { page: currentPage })}
                  </label>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3">
                    <input
                      type="radio"
                      name="crop-scope"
                      checked={applyToAll}
                      disabled={job.status === "processing"}
                      onChange={() => setApplyToAll(true)}
                    />
                    {t("crop.scope-all", { count: source.pageCount })}
                  </label>
                </div>
              </fieldset>

              <label className="block space-y-2 text-sm font-medium text-slate-700">
                {t("core.tool.output-name")}
                <input
                  value={outputName}
                  disabled={job.status === "processing"}
                  onChange={(event) => setOutputName(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
                />
              </label>

              <Button
                variant="primary"
                onPress={process}
                className="w-full"
                isDisabled={job.status === "processing"}
              >
                {t("crop.submit")}
              </Button>
              <p className="text-pretty text-xs leading-5 text-slate-500">
                {t("crop.hint")}
              </p>
            </section>
          </div>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
