import { Camera, Expand, RotateCw } from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/cn";
import { useI18n } from "../../platform/i18n";
import { FileList } from "../../ui/files/FileList";
import { formatBytes } from "../../ui/lib/format";
import { Dialog } from "../../ui/primitives/Dialog";
import type { SelectedImage } from "./imageItems";
import type { ImageItems } from "./useImageItems";

/** An image turned inside a box of `box` classes. Quarter turns swap the two sides. */
function TurnedImage({ image, alt, box }: { image: SelectedImage; alt: string; box: string }) {
  const isSideways = image.rotation % 180 !== 0;
  return (
    <span className={cn("@container-[size] relative block", box)}>
      <img
        src={image.previewUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="absolute top-1/2 left-1/2 max-w-none object-contain"
        style={{
          width: isSideways ? "100cqh" : "100cqw",
          height: isSideways ? "100cqw" : "100cqh",
          transform: `translate(-50%, -50%) rotate(${image.rotation}deg)`,
        }}
      />
    </span>
  );
}

export interface ImageListProps {
  images: ImageItems;
  isDisabled?: boolean;
  /** Offered for photos taken with the camera. */
  onRetake?: (id: string) => void;
}

/** The images in page order, with turning, retaking and a larger view. */
export function ImageList({ images, isDisabled, onRetake }: ImageListProps) {
  const { t, locale } = useI18n();
  const [viewedId, setViewedId] = useState<string | null>(null);
  const viewed = images.items.find((item) => item.id === viewedId);
  return (
    <>
      <FileList
        thumbnailSize="large"
        items={images.items.map((image) => ({
          id: image.id,
          name: image.file.name,
          detail: formatBytes(image.file.size, locale),
          thumbnail: <TurnedImage image={image} alt="" box="size-full" />,
          actions: [
            {
              id: "rotate",
              label: t("core.images.rotate"),
              icon: RotateCw,
              onAction: () => images.rotate(image.id),
            },
          ],
          menu: [
            {
              id: "view",
              label: t("core.images.view"),
              icon: Expand,
              onAction: () => setViewedId(image.id),
            },
            ...(onRetake
              ? [
                  {
                    id: "retake",
                    label: t("core.images.retake"),
                    icon: Camera,
                    onAction: () => onRetake(image.id),
                  },
                ]
              : []),
          ],
        }))}
        isDisabled={isDisabled}
        onMove={images.move}
        onRemove={images.remove}
      />
      <Dialog
        title={viewed?.file.name ?? ""}
        isOpen={viewed !== undefined}
        onOpenChange={() => setViewedId(null)}
      >
        {viewed && <TurnedImage image={viewed} alt={viewed.file.name} box="h-[60dvh] w-full" />}
      </Dialog>
    </>
  );
}
