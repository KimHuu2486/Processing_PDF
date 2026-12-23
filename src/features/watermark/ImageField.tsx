import { ImagePlus } from "lucide-react";

import { useI18n } from "../../platform/i18n";
import { FileButton } from "../../ui/files/FileButton";
import { FileName } from "../../ui/files/FileName";
import type { WatermarkMessages } from "./operation";
import type { ChosenImage } from "./useMarkImage";

export function ImageField({ chosen, isDisabled }: { chosen: ChosenImage; isDisabled: boolean }) {
  const { t, text } = useI18n<WatermarkMessages>();
  const { image, error, choose } = chosen;
  return (
    <div className="grid min-w-0 gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {image && (
          <>
            <img src={image.previewUrl} alt="" className="size-11 rounded-sm bg-white object-contain ring-1 ring-border" />
            <span className="flex max-w-60 min-w-0">
              <FileName name={image.file.name} />
            </span>
          </>
        )}
        <FileButton
          icon={ImagePlus}
          accept={["image/jpeg", "image/png", ".jpg", ".jpeg", ".png"]}
          onFiles={([file]) => void choose(file)}
          isDisabled={isDisabled}
        >
          {image ? t("watermark.change-image") : t("watermark.choose-image")}
        </FileButton>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {text(error)}
        </p>
      ) : (
        !image && <p className="text-sm text-text-2">{t("watermark.image-types")}</p>
      )}
    </div>
  );
}
