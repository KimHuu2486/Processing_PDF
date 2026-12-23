import { dataOutput } from "../../pdf/jobData";
import { selectPages } from "../../pdf/pageSelection";
import { withPdfReader } from "../../pdf/render";
import { defineOperation } from "../../platform/operation";
import {
  type BlankPageReport,
  DEFAULT_BLANK_THRESHOLD,
  findBlankPagesOperation,
} from "./findBlankPages";

/** Darker than this, the most common shade is not paper. */
const DARKEST_PAPER = 160;
/** A pixel is ink if it differs from the paper by more than this. */
const INK_CONTRAST = 32;

function inkShare({ data }: ImageData): number {
  const shades = new Uint8Array(data.length / 4);
  const histogram = new Uint32Array(256);
  for (let index = 0; index < shades.length; index += 1) {
    const at = 4 * index;
    // The darkest channel, so that yellow or red on white counts in full.
    const shade = Math.min(data[at], data[at + 1], data[at + 2]);
    shades[index] = shade;
    histogram[shade] += 1;
  }
  const paper = histogram.indexOf(Math.max(...histogram));
  if (paper < DARKEST_PAPER) return 1;
  let ink = 0;
  for (const shade of shades) if (Math.abs(shade - paper) > INK_CONTRAST) ink += 1;
  return ink / shades.length;
}

export default defineOperation(
  findBlankPagesOperation,
  async ({ file, pages, threshold = DEFAULT_BLANK_THRESHOLD }, context) => {
    context.progress({ phase: "loading", fraction: null });
    return withPdfReader(file, async (reader) => {
      const selected = selectPages(pages, reader.pageCount);
      const ink: number[] = [];
      for (const [position, index] of selected.entries()) {
        ink.push(await reader.render(index, { scale: 1 }, async (canvas) =>
          inkShare(canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height))));
        context.progress({ phase: "processing", fraction: (position + 1) / selected.length });
      }
      const report: BlankPageReport = {
        blank: selected.filter((_, position) => ink[position] <= threshold),
        ink,
      };
      return dataOutput("blank-pages.json", report);
    });
  },
);
