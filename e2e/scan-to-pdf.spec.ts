import { PDFDocument } from "@cantoo/pdf-lib";

import { expectPdfDownload, openTool, pngFile, upload } from "./support/app";
import { expect, test } from "./support/test";

test("scan dùng ảnh fallback và tạo PDF không OCR", async ({ page }) => {
  await openTool(page, "scan-to-pdf", "Quét sang PDF");
  await upload(page, pngFile("scan.png"));
  await expect(page.getByText(/1 ảnh/)).toBeVisible();
  await page.getByRole("button", { name: "Tạo PDF" }).click();
  const { bytes } = await expectPdfDownload(page);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});

test("scan báo lỗi quyền camera nhưng vẫn giữ lựa chọn ảnh fallback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () =>
          Promise.reject(new DOMException("Denied", "NotAllowedError")),
      },
    });
  });
  await openTool(page, "scan-to-pdf", "Quét sang PDF");
  await page.getByRole("button", { name: "Mở camera" }).click();
  await expect(
    page.getByText(
      "Quyền camera bị từ chối. Bạn vẫn có thể chọn ảnh từ thiết bị.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chọn ảnh", exact: true }),
  ).toBeVisible();
});

test("scan gắn camera mock, chụp ảnh và dừng track khi rời route", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let stopped = false;
    Object.defineProperty(window, "__cameraStopped", {
      configurable: true,
      get: () => stopped,
    });
    const track = {
      stop: () => {
        stopped = true;
      },
    };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () =>
          Promise.resolve(
            { getTracks: () => [track] } as unknown as MediaStream,
          ),
      },
    });
    Object.defineProperty(HTMLVideoElement.prototype, "srcObject", {
      configurable: true,
      get(this: HTMLVideoElement) {
        return (this as HTMLVideoElement & { __stream?: MediaStream }).__stream;
      },
      set(this: HTMLVideoElement, value: MediaStream | null) {
        (this as HTMLVideoElement & { __stream?: MediaStream | null }).__stream =
          value;
      },
    });
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", {
      configurable: true,
      get: () => 320,
    });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", {
      configurable: true,
      get: () => 240,
    });
    HTMLVideoElement.prototype.play = () => Promise.resolve();
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      contextId: string,
      options?: unknown,
    ) {
      const context = originalGetContext.call(
        this,
        contextId as "2d",
        options as CanvasRenderingContext2DSettings,
      );
      if (context && "drawImage" in context) {
        context.drawImage = () => undefined;
      }
      return context;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });

  await openTool(page, "scan-to-pdf", "Quét sang PDF");
  await page.getByRole("button", { name: "Mở camera" }).click();
  await expect(
    page.getByLabel("Hình ảnh trực tiếp từ camera"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Chụp trang" }).click();
  await expect(page.getByText(/1 ảnh/)).toBeVisible();
  const originalPreview = await page.locator("img").getAttribute("src");
  await page.getByRole("button", { name: /^Thao tác khác với scan-/ }).click();
  await page.getByRole("menuitem", { name: "Chụp lại" }).click();
  await page.getByRole("button", { name: "Chụp ảnh thay thế" }).click();
  await expect(page.getByText(/1 ảnh/)).toBeVisible();
  await expect(page.locator("img")).not.toHaveAttribute("src", originalPreview!);
  await page.goto("./#/");
  // The photos exist only here, so leaving asks first.
  await page.getByRole("alertdialog").getByRole("button", { name: "Rời đi" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cameraStopped)))
    .toBe(true);
});

declare global {
  interface Window {
    __cameraStopped?: boolean;
  }
}
