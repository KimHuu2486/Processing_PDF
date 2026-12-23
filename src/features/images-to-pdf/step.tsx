import type { ImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { releaseSelectedImage, toImageInput } from "../shared/imageItems";
import { shape } from "../shared/readSettings";
import { defineStep, type StepFile } from "../shared/step";
import { imagesToPdfOperation } from "./operation";
import { selectImageOrSvg } from "./selectImageOrSvg";

type ImagesToPdfMessages = typeof import("./messages.vi").default;
type NoSettings = Record<never, never>;

const execution: Execution<ImagesToPdfInput> = { kind: "local", local: imagesToPdfOperation };

function Form() {
  const { t } = useI18n<ImagesToPdfMessages>();
  return <p className="text-sm text-text-2">{t("images-to-pdf.help")}</p>;
}

async function combine(files: readonly StepFile[], outputName: string): Promise<ImagesToPdfInput> {
  const images = [];
  for (const { file } of files) {
    const image = await selectImageOrSvg(file);
    images.push(toImageInput(image));
    releaseSelectedImage(image);
  }
  return { images, outputName };
}

export default defineStep<ImagesToPdfMessages>()({
  tool: "images-to-pdf",
  initial: (): NoSettings => ({}),
  Form,
  execution: () => execution,
  open: async (file) => ({ file, needsPassword: false }),
  toInput: (_, file, { outputName }) => combine([file], outputName),
  combine: (_, files, { outputName }) => combine(files, outputName),
  output: () => ({ suffix: "_images", extension: ".pdf" }),
  summary: () => "",
  isSettings: shape<NoSettings>({}),
});
