import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { Progress } from "../../ui/primitives/Progress";
import { Select } from "../../ui/primitives/Select";
import { TextField } from "../../ui/primitives/TextField";
import { findInLines, type Quad, readPageLines } from "../shared/editor/pageLines";
import { type Markup, MARKUPS } from "./marks";
import type { AnnotateMessages } from "./operation";

export interface FoundText {
  readonly pageIndex: number;
  readonly quads: readonly Quad[];
}

export interface SearchDialogProps {
  document: PDFDocumentProxy | null;
  /** The kind of mark that is chosen at first. */
  kind: Markup;
  onClose: () => void;
  onFound: (kind: Markup, places: FoundText[]) => void;
}

/** Marks every place of a text in the document: the way without dragging. */
export function SearchDialog({ document, kind: firstKind, onClose, onFound }: SearchDialogProps) {
  const { t } = useI18n<AnnotateMessages>();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState(firstKind);
  const [problem, setProblem] = useState<keyof AnnotateMessages | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const search = useRef<AbortController | null>(null);
  useEffect(() => () => search.current?.abort(), []);

  // Nothing is disabled meanwhile: that would take the focus, and with it Escape, out of the dialog.
  async function run() {
    if (!document || progress !== null) return;
    if (!query.trim()) return setProblem("annotate.search.missing");
    const controller = new AbortController();
    search.current = controller;
    setProblem(null);
    setProgress(0);
    const places: FoundText[] = [];
    try {
      for (let pageIndex = 0; pageIndex < document.numPages; pageIndex += 1) {
        const lines = await readPageLines(await document.getPage(pageIndex + 1));
        if (controller.signal.aborted) return;
        for (const quads of findInLines(lines, query)) places.push({ pageIndex, quads });
        setProgress(((pageIndex + 1) / document.numPages) * 100);
      }
    } catch {
      if (controller.signal.aborted) return;
      setProgress(null);
      return setProblem("annotate.search.failed");
    }
    setProgress(null);
    if (places.length === 0) setProblem("annotate.search.none");
    else onFound(kind, places);
  }

  return (
    <Dialog
      title={t("annotate.search.title")}
      isOpen
      onOpenChange={(isOpen) => !isOpen && onClose()}
      footer={
        <>
          <Button onPress={onClose}>{t("core.ui.cancel")}</Button>
          <Button variant="primary" onPress={() => void run()}>{t("annotate.search.action")}</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t("annotate.search.text")}
          help={t("annotate.search.help")}
          value={query}
          onChange={(value) => {
            setQuery(value);
            setProblem(null);
          }}
          error={problem ? t(problem) : undefined}
          autoFocus
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) void run();
          }}
        />
        <Select
          label={t("annotate.search.style")}
          value={kind}
          onChange={setKind}
          options={MARKUPS.map((id) => ({ id, label: t(`annotate.tool.${id}`) }))}
        />
        {progress !== null && <Progress label={t("annotate.search.reading")} value={progress} />}
      </div>
    </Dialog>
  );
}
