import type { ImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { formatBytes } from "../../ui/lib/format";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { releaseSelectedImage, toImageInput } from "../shared/imageItems";
import { ImageList } from "../shared/ImageList";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileAdmission } from "../shared/useFileAdmission";
import { useImageItems } from "../shared/useImageItems";
import { useOutputName } from "../shared/useOutputName";
import { useToolJob } from "../shared/useToolJob";
import { imagesToPdfOperation } from "./operation";
import { isSvg, selectImageOrSvg } from "./selectImageOrSvg";
import tool from "./tool";

type ImagesToPdfMessages = typeof import("./messages.vi").default;

const execution: Execution<ImagesToPdfInput> = { kind: "local", local: imagesToPdfOperation };

export default function ImagesToPdfTool() {
  const { t, locale } = useI18n<ImagesToPdfMessages>();
  const images = useImageItems();
  const { items } = images;
  const name = useOutputName(suffixedFileName(items[0]?.file.name ?? "", "_images"));
  const job = useToolJob(execution, { changes: [items, name.fileName], hasEdits: images.isEdited });
  const admission = useFileAdmission({
    kind: "image",
    parse: selectImageOrSvg,
    release: releaseSelectedImage,
    existing: items,
    onAccepted: images.add,
  });
  const isEmpty = items.length === 0;
  const partial = items.filter(({ isPartial }) => isPartial);

  function startOver() {
    admission.reset();
    images.clear();
    name.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={isEmpty}
      summary={t("core.images.summary", {
        count: items.length,
        size: formatBytes(items.reduce((sum, item) => sum + item.file.size, 0), locale),
      })}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("images-to-pdf.submit")}
          onRun={() => job.run({ images: items.map(toImageInput), outputName: name.fileName })}
          doneTitle={t("images-to-pdf.done", { count: items.length })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {!isEmpty && <ImageList images={images} isDisabled={admission.isBusy || job.isProcessing} />}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={!isEmpty}
          isDisabled={job.isProcessing}
          types={t("images-to-pdf.types")}
        />
        {partial.length > 0 && (
          <StatusLine
            tone="warning"
            text={t("images-to-pdf.svg-partial", { names: partial.map(({ file }) => file.name).join(", ") })}
          />
        )}
      </div>
      {!isEmpty && (
        <>
          <OutputNameField name={name} isDisabled={job.isProcessing} />
          <p className="text-sm text-text-2">
            {t("images-to-pdf.help")}
            {items.some(({ file }) => isSvg(file)) && ` ${t("images-to-pdf.svg-help")}`}
          </p>
        </>
      )}
    </ToolPage>
  );
}
