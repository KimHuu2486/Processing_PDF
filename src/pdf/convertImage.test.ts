// @vitest-environment node
import { canvases, livePixels } from "../test/canvas";

import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";

import { makeBmp, makePng, makeWebp } from "../../e2e/fixtures";
import imagesToPdf from "../features/images-to-pdf/images-to-pdf.op";
import { pixel, popplerRender, qpdfCheck, runNative, withoutNativeTools } from "../test/native";
import { inputFile, runOperation } from "../test/operation";
import { detectImageMimeType } from "./imageFormat";
import type { ImageInput, ImageMimeType, PageRotation } from "./types";

const image = (bytes: Uint8Array, mimeType: ImageMimeType, rotation: PageRotation = 0): ImageInput =>
  ({ ...inputFile(bytes, `image.${mimeType.slice(6)}`), mimeType, rotation });
const convert = async (...images: ImageInput[]) =>
  (await runOperation(imagesToPdf, { images, outputName: "out.pdf" })).output;

/** Transparent on the left, orange on the right. */
function photoWebp(alpha: boolean): Buffer {
  const canvas = createCanvas(64, 32);
  const context = canvas.getContext("2d");
  context.fillStyle = "rgb(0, 0, 200)";
  if (!alpha) context.fillRect(0, 0, 32, 32);
  context.fillStyle = "rgb(240, 120, 0)";
  context.fillRect(32, 0, 32, 32);
  return canvas.toBuffer("image/webp", 90);
}

const encodings = async (file: Blob) =>
  (await runNative(file, "pdfimages", "-list", "$file")).stdout.trim().split("\n").slice(2)
    .map((line) => line.trim().split(/\s+/)).map((cells) => `${cells[2]} ${cells[8]} ${cells[3]}x${cells[4]}`);

describe("detectImageMimeType", () => {
  it.each([
    [makePng(), "image/png"], [makeWebp(), "image/webp"], [makeBmp(), "image/bmp"],
  ])("tells formats apart by their bytes", async (bytes, type) => {
    expect(await detectImageMimeType(new Blob([new Uint8Array(bytes)]))).toBe(type);
  });

  it.each(["BMW is a car maker", "RIFF1234WAVEfmt "])("refuses %j", async (text) => {
    await expect(detectImageMimeType(new Blob([text]))).rejects.toMatchObject({ code: "unsupported-file" });
  });
});

describe.skipIf(withoutNativeTools)("images-to-pdf with WebP and BMP", () => {
  it("keeps the pixels of lossless images exactly", async () => {
    const output = await convert(image(makeWebp(40, 20, [30, 120, 200]), "image/webp"), image(makeBmp(20, 40), "image/bmp", 90));
    await qpdfCheck(output.files[0].blob);
    expect(await encodings(output.files[0].blob)).toEqual(["image image 40x20", "image image 20x40"]);
    const pages = await popplerRender(output.files[0].blob);
    expect(pages.map(({ width, height }) => width > height)).toEqual([true, true]);
    expect(pixel(pages[0], 421, 297)).toEqual([30, 120, 200]);
    expect(pixel(pages[1], 421, 297)).toEqual([160, 160, 160]);
  });

  it("stores a lossy photo as JPEG, but keeps transparency", async () => {
    const opaque = await convert(image(photoWebp(false), "image/webp"));
    expect(await encodings(opaque.files[0].blob)).toEqual(["image jpeg 64x32"]);
    const transparent = (await convert(image(photoWebp(true), "image/webp"))).files[0].blob;
    expect((await encodings(transparent)).map((line) => line.split(" ")[0])).toEqual(["image", "smask"]);
    const [page] = await popplerRender(transparent);
    expect(pixel(page, 200, 297)).toEqual([255, 255, 255]);
    expect(pixel(page, 640, 297)[0]).toBeGreaterThan(220);
  });

  it("says that an animation keeps only its first frame", async () => {
    // An extra, empty frame chunk is enough to announce an animation.
    const still = makeWebp();
    const animated = Buffer.concat([still, Buffer.from("ANMF\0\0\0\0", "latin1")]);
    animated.writeUInt32LE(animated.length - 8, 4);
    const output = await convert(image(still, "image/webp"), image(animated, "image/webp"));
    expect(output.warnings).toEqual([{ key: "images-to-pdf.first-frame", params: { pages: "2" } }]);
  });

  it("names a damaged file and releases every canvas", async () => {
    // The canvas library used here crashes on damaged WebP; e2e/operations covers that.
    const damaged = Buffer.from("plain text, nothing else");
    await expect(convert(image(damaged, "image/webp"))).rejects.toMatchObject({
      code: "unsupported-file", info: { file: "image.webp" },
    });
    expect(canvases.length).toBeGreaterThan(0);
    expect(livePixels()).toBe(0);
  });
});
