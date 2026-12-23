import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";

import { makePdf } from "./fixtures";
import { MOUNTS } from "./support/mounts";

for (const mount of MOUNTS) {
  test(`one build completes a merge when served under ${mount}`, async ({ page, baseURL }) => {
    const failed: string[] = [];
    page.on("response", (response) => {
      if (!response.ok()) failed.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(new URL(`${mount}#/merge`, baseURL).href);
    await page.locator('input[type="file"]').first().setInputFiles(
      await Promise.all(
        ["a.pdf", "b.pdf"].map(async (name) => ({ name, mimeType: "application/pdf", buffer: await makePdf(1) })),
      ),
    );
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Gộp PDF" }).click();
    const link = page.getByRole("link", { name: "Tải PDF xuống" });
    await expect(link).toBeVisible({ timeout: 20_000 });
    const downloadPromise = page.waitForEvent("download");
    await link.click();
    const chunks: Buffer[] = [];
    for await (const chunk of await (await downloadPromise).createReadStream()) chunks.push(Buffer.from(chunk));
    expect((await PDFDocument.load(Buffer.concat(chunks))).getPageCount()).toBe(2);
    expect(failed).toEqual([]);
  });
}
