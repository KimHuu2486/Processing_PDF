import { selectImage, type SelectedImage } from "../shared/imageItems";
import { svgToPng } from "./svgImage";

export const isSvg = (file: File) => /\.svg$/i.test(file.name);

/** Draws an SVG first, and keeps its name so that the list shows what the user chose. */
export async function selectImageOrSvg(file: File, signal?: AbortSignal): Promise<SelectedImage> {
  if (!isSvg(file) && file.type !== "image/svg+xml") return selectImage(file, signal);
  const { png, removedReferences } = await svgToPng(file, signal);
  const drawn = new File([png], file.name, { type: "image/png", lastModified: file.lastModified });
  return { ...(await selectImage(drawn, signal)), isPartial: removedReferences };
}
