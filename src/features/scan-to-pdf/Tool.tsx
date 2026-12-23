import { Camera, CameraOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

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
import { sanitizeFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { messagesOf, type Message } from "../../platform/messages";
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
import { scanToPdfOperation } from "./operation";
import tool from "./tool";

type ScanMessages = typeof import("./messages.vi").default;
const message = messagesOf<ScanMessages>();

const execution: Execution<ImagesToPdfInput> = { kind: "local", local: scanToPdfOperation };
const DEFAULT_NAME = "scan.pdf";

function cameraErrorMessage(error: unknown): Message {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return message("scan-to-pdf.error.denied");
    }
    if (error.name === "NotFoundError") {
      return message("scan-to-pdf.error.not-found");
    }
  }
  return message("scan-to-pdf.error.camera");
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Canvas could not be encoded")),
      "image/jpeg",
      0.92,
    );
  });
}

export default function ScanToPdfTool() {
  const { t } = useI18n<ScanMessages>();
  const [items, setItems] = useState<SelectedImage[]>([]);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [cameraError, setCameraError] = useState<Message | null>(null);
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const itemsRef = useRef(items);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraGeneration = useRef(0);
  const mountedRef = useRef(true);
  const captureRun = useRef(false);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "image",
    parse: selectImage,
    release: releaseSelectedImage,
    existing: items,
    onAccepted: (added) => setItems((current) => [...current, ...added]),
  });

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    const video = videoRef.current;
    if (!stream || !video) return;
    video.srcObject = stream;
    void video.play().catch(() => {
      setCameraError(message("scan-to-pdf.error.playback"));
    });
    return () => {
      video.srcObject = null;
    };
  }, [stream]);

  const stopCamera = useCallback(() => {
    cameraGeneration.current += 1;
    captureRun.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStream(null);
    setRetakeId(null);
    setCameraBusy(false);
    setCapturing(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cameraGeneration.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      itemsRef.current.forEach(releaseSelectedImage);
    };
  }, []);

  async function startCamera(targetId?: string) {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(message("scan-to-pdf.error.unsupported"));
      return;
    }
    stopCamera();
    setCameraBusy(true);
    const requestGeneration = cameraGeneration.current;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (
        !mountedRef.current ||
        cameraGeneration.current !== requestGeneration
      ) {
        nextStream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = nextStream;
      setStream(nextStream);
      setRetakeId(targetId ?? null);
    } catch (error) {
      if (
        mountedRef.current &&
        cameraGeneration.current === requestGeneration
      ) {
        setCameraError(cameraErrorMessage(error));
      }
    } finally {
      if (
        mountedRef.current &&
        cameraGeneration.current === requestGeneration
      ) {
        setCameraBusy(false);
      }
    }
  }

  async function capture() {
    if (captureRun.current) return;
    const video = videoRef.current;
    if (!video || video.videoWidth < 1 || video.videoHeight < 1) {
      setCameraError(message("scan-to-pdf.error.not-ready"));
      return;
    }
    captureRun.current = true;
    setCapturing(true);
    const captureGeneration = cameraGeneration.current;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No 2D canvas context");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await canvasToJpeg(canvas);
      if (
        !mountedRef.current ||
        cameraGeneration.current !== captureGeneration
      ) {
        return;
      }
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const file = new File([blob], `scan-${timestamp}.jpg`, {
        type: "image/jpeg",
      });
      const replaced = items.find((item) => item.id === retakeId);
      if (retakeId && !replaced) return;
      await admission.addFiles([file], {
        existing: replaced ? items.filter((item) => item.id !== replaced.id) : items,
        onAccepted: (added) => {
          if (!mountedRef.current || cameraGeneration.current !== captureGeneration) {
            added.forEach(releaseSelectedImage);
            return;
          }
          const captured = added[0];
          if (replaced) {
            releaseSelectedImage(replaced);
            setItems((current) => current.map((item) =>
              item.id === replaced.id ? { ...captured, id: replaced.id } : item,
            ));
          } else {
            setItems((current) => [...current, captured]);
          }
          setRetakeId(null);
          setInputError(null);
        },
      });
    } catch (error) {
      console.error("Camera capture failed", error);
      setCameraError(message("scan-to-pdf.error.capture"));
    } finally {
      captureRun.current = false;
      if (
        mountedRef.current &&
        cameraGeneration.current === captureGeneration
      ) {
        setCapturing(false);
      }
    }
  }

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
    stopCamera();
    job.run({
      images: items.map(toImageInput),
      outputName: sanitizeFileName(outputName, DEFAULT_NAME),
    });
  }

  function resetAll() {
    stopCamera();
    items.forEach(releaseSelectedImage);
    admission.reset();
    setItems([]);
    setCameraError(null);
    setCapturing(false);
    captureRun.current = false;
    setInputError(null);
    setOutputName(DEFAULT_NAME);
    job.reset();
  }

  const totalBytes = items.reduce(
    (total, image) => total + image.file.size,
    0,
  );

  return (
    <ToolLayout
      title={t("scan-to-pdf.title")}
      description={t("scan-to-pdf.description")}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={items.length > 0 || stream !== null || admission.isBusy}
      notice={t("scan-to-pdf.notice")}
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">{t("scan-to-pdf.camera")}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {t("scan-to-pdf.camera-hint")}
              </p>
            </div>
            {!stream ? (
              <Button
                variant="primary"
                onPress={() => startCamera()}
                isDisabled={
                  admission.isBusy || cameraBusy ||
                  job.status === "processing" ||
                  job.status === "done"
                }
              >
                <Camera className="size-4" aria-hidden="true" />
                {t(cameraBusy ? "scan-to-pdf.camera-opening" : "scan-to-pdf.camera-open")}
              </Button>
            ) : (
              <Button variant="secondary" onPress={() => { admission.cancel(); stopCamera(); }}>
                <CameraOff className="size-4" aria-hidden="true" />
                {t("scan-to-pdf.camera-close")}
              </Button>
            )}
          </div>

          {stream && (
            <div className="mt-4">
              <div className="overflow-hidden rounded-xl bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="max-h-[65dvh] w-full object-contain"
                  aria-label={t("scan-to-pdf.camera-live")}
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  onPress={capture}
                  isDisabled={capturing || admission.isBusy}
                >
                  <Camera className="size-5" aria-hidden="true" />
                  {t(
                    capturing
                      ? "scan-to-pdf.capturing"
                      : retakeId
                        ? "scan-to-pdf.capture-replacement"
                        : "scan-to-pdf.capture",
                  )}
                </Button>
                {retakeId && (
                  <Button
                    onPress={() => setRetakeId(null)}
                    variant="ghost"
                    isDisabled={capturing || admission.isBusy}
                  >
                    {t("scan-to-pdf.retake-cancel")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </section>

        {cameraError && (
          <InlineError
            title={t("scan-to-pdf.camera-error")}
            message={cameraError}
            onDismiss={() => setCameraError(null)}
          />
        )}

        <FileDropzone
          accept={tool.accept}
          multiple
          disabled={
            admission.isBusy || job.status === "processing" ||
            job.status === "done" ||
            capturing
          }
          title={t("scan-to-pdf.drop-title")}
          description={t("scan-to-pdf.drop-description")}
          buttonLabel={t("core.dropzone.images-button")}
          onFiles={admission.addFiles}
          onError={setInputError}
          className="min-h-52"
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
              <h2 className="font-semibold text-slate-900">{t("scan-to-pdf.pages")}</h2>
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
              onRetake={(id) => startCamera(id)}
              label={t("scan-to-pdf.sortable")}
              disabled={
                admission.isBusy || job.status === "processing" || capturing || cameraBusy
              }
            />

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <label
                htmlFor="scan-output-name"
                className="mb-2 block text-sm font-medium text-slate-800"
              >
                {t("core.tool.output-name")}
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="scan-output-name"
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
                  {t("scan-to-pdf.submit")}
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
