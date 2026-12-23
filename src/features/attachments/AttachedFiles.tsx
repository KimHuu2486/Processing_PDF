import { Download } from "lucide-react";
import { useEffect, useState } from "react";

import type { OutputFile } from "../../platform/job";
import { useI18n } from "../../platform/i18n";
import { FileName } from "../../ui/files/FileName";
import { formatBytes } from "../../ui/lib/format";
import { Button } from "../../ui/primitives/Button";
import { Icon } from "../../ui/primitives/Icon";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useZipDownload } from "../shared/useZipDownload";
import type { AttachmentsMessages } from "./operation";

interface Saveable extends OutputFile {
  readonly size: number;
  readonly url: string;
}

/** The files inside the document. Each row saves its file. */
export function AttachedFiles({ files }: { files: readonly OutputFile[] }) {
  const { t, locale } = useI18n<AttachmentsMessages>();
  const [items, setItems] = useState<readonly Saveable[]>([]);
  useEffect(() => {
    const created = files.map((file) => ({ ...file, size: file.blob.size, url: URL.createObjectURL(file.blob) }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the addresses must be freed with the effect
    setItems(created);
    return () => created.forEach(({ url }) => URL.revokeObjectURL(url));
  }, [files]);
  const zip = useZipDownload(items, () => {});

  return (
    <div className="grid min-w-0 gap-2">
      <ul className="min-w-0 rounded-md border border-border bg-surface">
        {items.map(({ name, size, url }) => (
          <li key={url} className="border-b border-border last:border-b-0">
            <a
              href={url}
              download={name}
              aria-label={t("attachments.save", { name })}
              className="flex min-h-13 min-w-0 items-center gap-3 px-3 text-text hover:bg-text/8 focus-visible:-outline-offset-2"
            >
              <FileName name={name} className="flex-1" />
              <span className="shrink-0 text-sm text-text-2 tabular-nums">{formatBytes(size, locale)}</span>
              <Icon icon={Download} />
            </a>
          </li>
        ))}
      </ul>
      {items.length > 1 && (
        <Button icon={Download} onPress={zip.start} isDisabled={zip.status === "packing"} className="justify-self-start">
          {t("attachments.save-all")}
        </Button>
      )}
      {zip.status === "failed" && <StatusLine tone="error" text={t("attachments.save-all-failed")} />}
    </div>
  );
}
