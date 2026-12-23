import { releaseSelectedImage, selectImage, type SelectedImage } from "../shared/imageItems";

/** An image as displayed, after the orientation stored by a camera. */
export interface MarkImage extends SelectedImage {
  readonly width: number;
  readonly height: number;
}

/** Null for an image that is neither JPG nor PNG. Throws a JobError for a file that cannot be read. */
export async function readMarkImage(file: File): Promise<MarkImage | null> {
  const selected = await selectImage(file);
  if (!["image/jpeg", "image/png"].includes(selected.file.type)) {
    releaseSelectedImage(selected);
    return null;
  }
  const image = new Image();
  image.src = selected.previewUrl;
  await image.decode();
  return { ...selected, width: image.naturalWidth, height: image.naturalHeight };
}
