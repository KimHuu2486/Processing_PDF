import { Camera, CameraOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { useI18n } from "../../platform/i18n";
import { messagesOf, type Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { formatBytes } from "../../ui/lib/format";
import { Button } from "../../ui/primitives/Button";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { releaseSelectedImage, selectImage, toImageInput } from "../shared/imageItems";
import { ImageList } from "../shared/ImageList";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileAdmission } from "../shared/useFileAdmission";
import { useImageItems } from "../shared/useImageItems";
import { useOutputName } from "../shared/useOutputName";
import { useToolJob } from "../shared/useToolJob";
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
  const { t, text, locale } = useI18n<ScanMessages>();
  const images = useImageItems();
  const { items } = images;
  const [hasPhotos, setHasPhotos] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [cameraError, setCameraError] = useState<Message | null>(null);
  const [retakeId, setRetakeId] = useState<string | null>(null);
  const name = useOutputName(DEFAULT_NAME);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraGeneration = useRef(0);
  const mountedRef = useRef(true);
  const captureRun = useRef(false);
  const job = useToolJob(execution, {
    changes: [items, name.fileName],
    // Photos from the camera exist nowhere else.
    hasEdits: items.length > 0 && (images.isEdited || hasPhotos),
  });
  const admission = useFileAdmission({
    kind: "image",
    parse: selectImage,
    release: releaseSelectedImage,
    existing: items,
    onAccepted: images.add,
  });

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
          if (replaced) images.replace(replaced.id, captured);
          else images.add([captured]);
          setHasPhotos(true);
          setRetakeId(null);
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

  function process() {
    stopCamera();
    job.run({ images: items.map(toImageInput), outputName: name.fileName });
  }

  function startOver() {
    stopCamera();
    admission.reset();
    images.clear();
    setHasPhotos(false);
    setCameraError(null);
    name.reset();
    job.reset();
  }

  const isEmpty = items.length === 0;
  const isSaving = capturing || admission.isBusy;

  return (
    <ToolPage
      tool={tool}
      isEmpty={isEmpty}
      summary={t("core.images.summary", {
        count: items.length,
        size: formatBytes(items.reduce((sum, item) => sum + item.file.size, 0), locale),
      })}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("scan-to-pdf.submit")}
          onRun={process}
          doneTitle={t("scan-to-pdf.done", { count: items.length })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {stream ? (
          <section aria-label={t("scan-to-pdf.camera")} className="grid gap-3">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="max-h-[60dvh] w-full rounded-md bg-black object-contain"
              aria-label={t("scan-to-pdf.camera-live")}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={Camera} onPress={capture} isDisabled={isSaving}>
                {t(
                  capturing
                    ? "scan-to-pdf.capturing"
                    : retakeId
                      ? "scan-to-pdf.capture-replacement"
                      : "scan-to-pdf.capture",
                )}
              </Button>
              {retakeId && (
                <Button onPress={() => setRetakeId(null)} isDisabled={isSaving}>
                  {t("scan-to-pdf.retake-cancel")}
                </Button>
              )}
              <Button
                icon={CameraOff}
                onPress={() => {
                  admission.cancel();
                  stopCamera();
                }}
              >
                {t("scan-to-pdf.camera-close")}
              </Button>
            </div>
          </section>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={isEmpty ? "primary" : "secondary"}
              icon={Camera}
              onPress={() => startCamera()}
              isDisabled={admission.isBusy || cameraBusy || job.isProcessing}
            >
              {t(cameraBusy ? "scan-to-pdf.camera-opening" : "scan-to-pdf.camera-open")}
            </Button>
            {cameraBusy && <Button onPress={stopCamera}>{t("core.ui.cancel")}</Button>}
          </div>
        )}
        {cameraError && <StatusLine tone="error" text={text(cameraError)} />}
        {!isEmpty && (
          <ImageList
            images={images}
            isDisabled={isSaving || cameraBusy || job.isProcessing}
            onRetake={(id) => void startCamera(id)}
          />
        )}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={!isEmpty}
          isDisabled={capturing || job.isProcessing}
          isSecondary
        />
      </div>
      {!isEmpty && (
        <>
          <OutputNameField name={name} isDisabled={job.isProcessing} />
          <p className="text-sm text-text-2">{t("scan-to-pdf.help")}</p>
        </>
      )}
    </ToolPage>
  );
}
