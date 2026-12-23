import { webpInfo } from "../../pdf/convertImage";
import { formatPages } from "../../pdf/copyWarnings";
import { imagesToPdf } from "../../pdf/imagesToPdf";
import { messagesOf } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { imagesToPdfOperation } from "./operation";

const message = messagesOf<typeof import("./messages.vi").default>();

export default defineOperation(imagesToPdfOperation, async (input, context) => {
  const output = await imagesToPdf(input, context);
  const animated: number[] = [];
  for (const [index, { mimeType, blob }] of input.images.entries()) {
    if (mimeType === "image/webp" && (await webpInfo(blob)).animated) animated.push(index + 1);
  }
  return {
    ...output,
    warnings: animated.length ? [message("images-to-pdf.first-frame", { pages: formatPages(animated) })] : [],
  };
});
