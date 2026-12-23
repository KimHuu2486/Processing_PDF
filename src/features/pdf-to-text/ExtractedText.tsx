import { Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { useI18n } from "../../platform/i18n";
import { formatNumber } from "../../ui/lib/format";
import { Button } from "../../ui/primitives/Button";
import { StatusLine } from "../../ui/primitives/StatusLine";
import type { PdfToTextMessages } from "./operation";

/** Browsers become slow with more text than this in one block. */
const SHOWN_CHARACTERS = 20_000;

export interface ExtractedTextProps {
  file: Blob;
  onCopied: () => void;
}

/** The text of the result, to read and to copy. */
export function ExtractedText({ file, onCopied }: ExtractedTextProps) {
  const { t, locale } = useI18n<PdfToTextMessages>();
  const [content, setContent] = useState<string | null>(null);
  const [copying, setCopying] = useState<"done" | "failed" | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void file.text().then((loaded) => {
      if (isCurrent) setContent(loaded);
    });
    return () => {
      isCurrent = false;
    };
  }, [file]);

  if (content === null) return null;

  async function copy(all: string) {
    try {
      await navigator.clipboard.writeText(all);
      setCopying("done");
      onCopied();
    } catch {
      setCopying("failed");
    }
  }

  const isCut = content.length > SHOWN_CHARACTERS;
  return (
    <div className="grid min-w-0 gap-2">
      <div
        role="region"
        aria-label={t("pdf-to-text.result")}
        tabIndex={0}
        className="max-h-96 min-w-0 overflow-y-auto overscroll-contain rounded-md border border-border bg-surface p-3 text-sm wrap-anywhere whitespace-pre-wrap"
      >
        {content.slice(0, SHOWN_CHARACTERS).trim()}
      </div>
      {isCut && (
        <p className="text-sm text-text-2">
          {t("pdf-to-text.cut", { count: formatNumber(SHOWN_CHARACTERS, locale) })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3">
        <Button icon={Copy} onPress={() => void copy(content)}>
          {t("pdf-to-text.copy")}
        </Button>
        {copying && (
          <StatusLine
            tone={copying === "done" ? "success" : "error"}
            text={t(copying === "done" ? "pdf-to-text.copied" : "pdf-to-text.copy-failed")}
          />
        )}
      </div>
    </div>
  );
}
