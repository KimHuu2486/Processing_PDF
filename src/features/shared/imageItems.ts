import { detectImageMimeType } from "../../pdf/imageFormat";
import type { ImageInput, ImageMimeType, PageRotation } from "../../pdf/types";
import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { toInputFile } from "./inputFile";

export type SelectedImage = {
  id: string;
  file: File;
  previewUrl: string;
  rotation: PageRotation;
  /** Something that the image refers to is outside its file and does not show. */
  isPartial?: boolean;
};

function imageError(key: "core.input.image-corrupt" | "core.input.image-undecodable") {
  return new JobError("unsupported-file", { message: coreMessage(key) });
}

export async function selectImage(file: File, signal?: AbortSignal): Promise<SelectedImage> {
  signal?.throwIfAborted();
  const mimeType = await detectImageMimeType(file);
  signal?.throwIfAborted();
  const normalized = file.type === mimeType ? file : new File([file], file.name, {
    type: mimeType, lastModified: file.lastModified,
  });
  const previewUrl = URL.createObjectURL(normalized);
  try {
    await new Promise<void>((resolve, reject) => {
      const image = new Image();
      const cleanup = () => {
        image.onload = null;
        image.onerror = null;
        signal?.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        image.src = "";
        reject(new DOMException("Aborted", "AbortError"));
      };
      image.onload = () => {
        cleanup();
        if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve();
        else reject(imageError("core.input.image-corrupt"));
      };
      image.onerror = () => {
        cleanup();
        reject(imageError("core.input.image-undecodable"));
      };
      signal?.addEventListener("abort", abort, { once: true });
      image.src = previewUrl;
    });
    signal?.throwIfAborted();
    return { id: crypto.randomUUID(), file: normalized, previewUrl, rotation: 0 };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}

/** The file type was set from the image's own bytes when it was selected. */
export function toImageInput(image: SelectedImage): ImageInput {
  return {
    ...toInputFile(image, image.id),
    mimeType: image.file.type as ImageMimeType,
    rotation: image.rotation,
  };
}

export function releaseSelectedImage(image: SelectedImage) {
  URL.revokeObjectURL(image.previewUrl);
}

export function rotateImage(
  image: SelectedImage,
  direction: 90 | -90 = 90,
): SelectedImage {
  const rotation = ((image.rotation + direction + 360) % 360) as PageRotation;
  return { ...image, rotation };
}
