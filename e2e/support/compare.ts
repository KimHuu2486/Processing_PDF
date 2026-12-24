import type { Page } from "@playwright/test";

import { blockDifference, decodeImage, popplerRender } from "../../src/test/native";

/** Largest difference between the page on screen and the same page of a file as poppler draws it, 0 to 255. */
export async function screenDifference(page: Page, bytes: Uint8Array, pageWidth: number, pageNumber = 1): Promise<number> {
  const paper = page.locator("[data-page-objects]").locator("xpath=..");
  // Rounded edges of the element would shift the picture by a pixel.
  const { width } = (await paper.boundingBox())!;
  const screen = await decodeImage(await paper.screenshot({ scale: "css" }));
  const file = (await popplerRender(bytes, (72 * width) / pageWidth))[pageNumber - 1];
  return blockDifference(screen, file, 16);
}
