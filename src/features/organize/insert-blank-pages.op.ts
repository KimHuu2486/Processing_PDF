import { PDFName } from "@cantoo/pdf-lib";

import { loadPdf, savePdf } from "../../pdf/document";
import { normalizeRotation } from "../../pdf/geometry";
import { movePageLabels } from "../../pdf/pageLabels";
import { validatePageRange } from "../../pdf/validation";
import { defineOperation } from "../../platform/operation";
import { insertBlankPagesOperation, message } from "./operation";

const USER_UNIT = PDFName.of("UserUnit");

export default defineOperation(insertBlankPagesOperation, async ({ file, insertions, outputName }, context) => {
  const document = await loadPdf(file);
  const pages = document.getPages().slice();
  // Position 0 is valid here, so only positions behind a page are checked as pages.
  insertions.filter(({ position }) => position > 0).forEach(({ position }) =>
    validatePageRange({ start: position, end: position }, pages.length));

  const total = insertions.reduce((sum, { count }) => sum + count, 0);
  let done = 0;
  // From the end, so that earlier positions stay valid.
  const ordered = [...insertions].sort((a, b) => b.position - a.position);
  for (const { position, count, size } of ordered) {
    const neighbour = pages[Math.max(0, position - 1)];
    const { width, height } = neighbour.getCropBox();
    const sideways = normalizeRotation(neighbour.getRotation().angle) % 180 !== 0;
    const displayed: [number, number] = sideways ? [height, width] : [width, height];
    for (let copy = 0; copy < count; copy += 1) {
      const page = document.insertPage(position, size ? [size.width, size.height] : displayed);
      const unit = neighbour.node.get(USER_UNIT);
      if (unit && !size) page.node.set(USER_UNIT, unit);
      done += 1;
      context.progress({
        phase: "processing",
        fraction: done / total,
        message: message("organize.insert-progress", { current: done, total }),
      });
    }
  }
  movePageLabels(document, (start) =>
    start + insertions.reduce((sum, { position, count }) => (position <= start ? sum + count : sum), 0));
  return savePdf(document, outputName, context);
});
