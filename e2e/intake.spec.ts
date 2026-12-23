// Files arrive by drop and by paste on every screen that takes files.
import type { Page } from "@playwright/test";

import { makePdf, makePng } from "./fixtures";
import { openTool, pdfFile, pngFile, type UploadFile } from "./support/app";
import { routes, type Route } from "./support/states";
import { expect, test } from "./support/test";

/** Drops the file on the edge of the window, or pastes it with nothing focused. */
async function hand(page: Page, way: "drop" | "paste", { name, mimeType, buffer }: UploadFile) {
  await page.evaluate(
    ({ way, name, mimeType, data }) => {
      const files = new DataTransfer();
      files.items.add(new File([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], name, { type: mimeType }));
      const options = { bubbles: true, cancelable: true };
      if (way === "paste") document.body.dispatchEvent(new ClipboardEvent("paste", { ...options, clipboardData: files }));
      else
        for (const type of ["dragenter", "dragover", "drop"]) {
          document.body.dispatchEvent(new DragEvent(type, { ...options, dataTransfer: files }));
        }
    },
    { way, name, mimeType, data: buffer.toString("base64") },
  );
}

async function fileFor({ loaded }: Route): Promise<UploadFile> {
  if (loaded?.file) return loaded.file();
  return loaded?.kind === "image" ? pngFile("a.png", makePng()) : pdfFile("a.pdf", await makePdf(2));
}

for (const way of ["drop", "paste"] as const) {
  for (const route of routes.filter(({ route }) => !route.includes("?"))) {
    test(`${route.route || "home"} takes a file by ${way}`, async ({ page }) => {
      await openTool(page, route.route, route.title);
      await route.loaded?.before?.(page);
      const file = await fileFor(route);
      await hand(page, way, file);
      if (!route.loaded) {
        await expect(page.getByRole("dialog", { name: "Chọn việc cần làm với tệp này" })).toBeVisible();
        return;
      }
      await expect(page.getByText(file.name).first()).toBeVisible();
    });
  }
}
