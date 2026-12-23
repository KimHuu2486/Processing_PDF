import { useEffect, useRef, useState } from "react";

import {
  Button,
  FileDropzone,
  formatBytes,
  InlineError,
  JobErrorNotice,
  JobStatus,
  ToolLayout,
} from "../../components";
import type { ImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { sanitizeFileName, suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { ImageGridEditor } from "../shared/ImageGridEditor";
import {
  releaseSelectedImage,
  rotateImage,
  selectImage,
  toImageInput,
  type SelectedImage,
} from "../shared/imageItems";
import { useFileAdmission } from "../shared/useFileAdmission";
import { imagesToPdfOperation } from "./operation";
import tool from "./tool";

type ImagesToPdfMessages = typeof import("./messages.vi").default;

const execution: Execution<ImagesToPdfInput> = { kind: "local", local: imagesToPdfOperation };
const DEFAULT_NAME = "images.pdf";

export default function ImagesToPdfTool() {
  const { t, localized } = useI18n<ImagesToPdfMessages>();
  const [items, setItems] = useState<SelectedImage[]>([]);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const itemsRef = useRef(items);
  const job = useJob(execution);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(
    () => () => {
      itemsRef.current.forEach(releaseSelectedImage);
    },
    [],
  );

  const admission = useFileAdmission({
    kind: "image",
    parse: selectImage,
    release: releaseSelectedImage,
    existing: items,
    onAccepted: (added) => {
      setItems((current) => [...current, ...added]);
      if (items.length === 0) {
        setOutputName(suffixedFileName(added[0].file.name, "_images"));
      }
    },
  });

  function remove(id: string) {
    setItems((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) releaseSelectedImage(removed);
      return current.filter((item) => item.id !== id);
    });
  }

  function rotate(id: string) {
    setItems((current) =>
      current.map((item) => (item.id === id ? rotateImage(item) : item)),
    );
  }

  function process() {
    setInputError(null);
    job.run({
      images: items.map(toImageInput),
      outputName: sanitizeFileName(outputName, DEFAULT_NAME),
    });
  }

  function resetAll() {
    items.forEach(releaseSelectedImage);
    admission.reset();
    setItems([]);
    setOutputName(DEFAULT_NAME);
    setInputError(null);
    job.reset();
  }

  const totalBytes = items.reduce(
    (total, image) => total + image.file.size,
    0,
  );

  return (
    <ToolLayout
      title={localized(tool.title)}
      description={localized(tool.description)}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={items.length > 0 || admission.isBusy}
      notice={t("images-to-pdf.notice")}
    >
      <div className="space-y-6">
        <FileDropzone
          accept={tool.accept}
          multiple
          disabled={
            admission.isBusy || job.status === "processing" || job.status === "done"
          }
          title={t("images-to-pdf.drop-title")}
          description={t("images-to-pdf.drop-description")}
          buttonLabel={t("core.dropzone.images-button")}
          onFiles={admission.addFiles}
          onError={setInputError}
        />

        <FileAdmissionFeedback admission={admission} />

        {inputError && (
          <InlineError
            message={inputError}
            onDismiss={() => setInputError(null)}
          />
        )}
        <JobErrorNotice job={job} />

        {items.length > 0 && job.status !== "done" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">{t("images-to-pdf.order")}</h2>
              <p className="text-sm text-slate-500 tabular-nums">
                {t("core.images.summary", {
                  count: items.length,
                  size: formatBytes(totalBytes),
                })}
              </p>
            </div>
            <ImageGridEditor
              items={items}
              onReorder={setItems}
              onRotate={rotate}
              onDelete={remove}
              disabled={admission.isBusy || job.status === "processing"}
            />

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <label
                htmlFor="images-output-name"
                className="mb-2 block text-sm font-medium text-slate-800"
              >
                {t("core.tool.output-name")}
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="images-output-name"
                  value={outputName}
                  disabled={job.status === "processing"}
                  onChange={(event) => setOutputName(event.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
                />
                <Button
                  variant="primary"
                  onPress={process}
                  isDisabled={admission.isBusy || job.status === "processing"}
                >
                  {t("images-to-pdf.submit")}
                </Button>
              </div>
            </section>
          </>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
