import type { InputFile } from "../platform/job";

export type PageRotation = 0 | 90 | 180 | 270;
export type ImageMimeType = "image/jpeg" | "image/png" | "image/webp" | "image/bmp";
export type ExifOrientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface ImageInput extends InputFile {
  readonly mimeType: ImageMimeType;
  readonly rotation: PageRotation;
  readonly exifOrientation?: ExifOrientation;
}

/** Shares of the displayed page to cut off, from 0 up to but excluding 1. */
export interface CropMargins {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One-based and inclusive. */
export interface PageRange {
  start: number;
  end: number;
}

export type PageNumberPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";
