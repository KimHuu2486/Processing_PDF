import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { Progress } from "../../ui/primitives/Progress";
import { TextField } from "../../ui/primitives/TextField";
import type { Box } from "../shared/editor/boxMath";
import { findText, measureWithCanvas } from "./findText";
import type { RedactMessages } from "./operation";

export interface FoundPlace {
  readonly pageIndex: number;
  readonly box: Box;
}

export interface SearchDialogProps {
  document: PDFDocumentProxy | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Returns how many places were new. The dialog closes unless that is none. */
  onFound: (places: FoundPlace[]) => number;
}

/** Marks every place of a text in the whole document. */
export function SearchDialog({ document, isOpen, onOpenChange, onFound }: SearchDialogProps) {
  const { t } = useI18n<RedactMessages>();
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState<keyof RedactMessages | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const search = useRef<AbortController | null>(null);
  useEffect(() => () => search.current?.abort(), []);

  const close = () => {
    search.current?.abort();
    setProgress(null);
    setProblem(null);
    onOpenChange(false);
  };

  async function run() {
    if (!document || progress !== null) return;
    if (!query.trim()) return setProblem("redact.search.missing");
    const controller = new AbortController();
    search.current = controller;
    setProblem(null);
    setProgress(0);
    const places: FoundPlace[] = [];
    try {
      const measure = measureWithCanvas();
      for (let index = 0; index < document.numPages; index += 1) {
        const page = await document.getPage(index + 1);
        for (const box of await findText(page, query, measure)) places.push({ pageIndex: index, box });
        if (controller.signal.aborted) return;
        setProgress(((index + 1) / document.numPages) * 100);
      }
    } catch {
      if (!controller.signal.aborted) {
        setProgress(null);
        setProblem("redact.search.failed");
      }
      return;
    }
    setProgress(null);
    if (places.length === 0) setProblem("redact.search.none");
    else if (onFound(places) === 0) setProblem("redact.search.known");
    else {
      setQuery("");
      close();
    }
  }

  return (
    <Dialog
      title={t("redact.search.title")}
      isOpen={isOpen}
      onOpenChange={(open) => (open ? onOpenChange(true) : close())}
      footer={
        <>
          <Button onPress={close}>{t("core.ui.cancel")}</Button>
          <Button variant="primary" onPress={() => void run()} isDisabled={progress !== null}>
            {t("redact.search.action")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t("redact.search.text")}
          help={t("redact.search.help")}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setProblem(null);
          }}
          error={problem ? t(problem) : undefined}
          autoFocus
          isDisabled={progress !== null}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) void run();
          }}
        />
        {progress !== null && <Progress label={t("redact.search.reading")} value={progress} />}
      </div>
    </Dialog>
  );
}
