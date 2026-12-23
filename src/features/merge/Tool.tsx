import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { FileList } from "../../ui/files/FileList";
import { formatBytes } from "../../ui/lib/format";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { moveItem } from "../shared/moveItem";
import { OutputNameField } from "../shared/OutputNameField";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { PdfRowThumbnail } from "../shared/PdfRowThumbnail";
import { routeOption } from "../shared/routeParam";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileAdmission } from "../shared/useFileAdmission";
import { useOutputName } from "../shared/useOutputName";
import { useToolJob } from "../shared/useToolJob";
import {
  mergeAlternateOperation,
  mergeOperation,
  type MergeAlternateInput,
  type MergeInput,
  type MergeMessages,
} from "./operation";
import tool from "./tool";

type Order = "sequential" | "alternate";

const executions: Record<Order, Execution<MergeInput | MergeAlternateInput>> = {
  sequential: { kind: "local", local: mergeOperation },
  alternate: { kind: "local", local: mergeAlternateOperation },
};

type MergeItem = SelectedPdf & { id: string; reverse: boolean };

export default function MergeTool() {
  const { t, locale } = useI18n<MergeMessages>();
  const [items, setItems] = useState<MergeItem[]>([]);
  const [order, setOrder] = useState<Order>(() => routeOption("mode", ["sequential", "alternate"]));
  const [isReordered, setReordered] = useState(false);
  const name = useOutputName(suffixedFileName(items[0]?.file.name ?? "", "_merged"));
  const job = useToolJob(executions[order], { changes: [items, order, name.fileName], hasEdits: isReordered });
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    existing: items,
    onAccepted: (loaded) =>
      setItems((current) => [
        ...current,
        ...loaded.map((item) => ({ ...item, id: crypto.randomUUID(), reverse: false })),
      ]),
  });

  const isEmpty = items.length === 0;
  const isLocked = admission.isBusy || job.isProcessing;

  function run() {
    const { fileName: outputName } = name;
    if (order === "sequential") {
      job.run({ files: items.map((item) => toInputFile(item, item.id)), outputName });
    } else {
      const sources = items.map((item) => ({ file: toInputFile(item, item.id), reverse: item.reverse }));
      job.run({ sources, outputName });
    }
  }

  function startOver() {
    admission.reset();
    setItems([]);
    setReordered(false);
    name.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={isEmpty}
      summary={t("merge.summary", {
        files: items.length,
        pages: items.reduce((sum, item) => sum + item.pageCount, 0),
        size: formatBytes(items.reduce((sum, item) => sum + item.file.size, 0), locale),
      })}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("merge.submit")}
          missing={items.length < 2 ? t("merge.missing") : undefined}
          onRun={run}
          doneTitle={t("merge.done", { files: items.length })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {!isEmpty && (
          <FileList
            items={items.map(({ id, file, pageCount }) => ({
              id,
              name: file.name,
              detail: t("core.tool.pages-and-size", {
                count: pageCount,
                size: formatBytes(file.size, locale),
              }),
              thumbnail: <PdfRowThumbnail file={file} />,
            }))}
            isDisabled={isLocked}
            onMove={(from, to) => {
              setItems((current) => moveItem(current, from, to));
              setReordered(true);
            }}
            onRemove={(id) => setItems((current) => current.filter((item) => item.id !== id))}
          />
        )}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={!isEmpty}
          isDisabled={job.isProcessing}
        />
      </div>
      {!isEmpty && (
        <>
          <div className="grid gap-2">
            <Segmented
              label={t("merge.order")}
              value={order}
              onChange={setOrder}
              isDisabled={job.isProcessing}
              options={(["sequential", "alternate"] as const).map((id) => ({ id, label: t(`merge.order.${id}`) }))}
            />
            {order === "alternate" && <p className="text-sm text-text-2">{t("merge.alternate-help")}</p>}
          </div>
          {order === "alternate" && (
            <fieldset className="grid min-w-0">
              <legend>{t("merge.reverse")}</legend>
              <p className="text-sm text-text-2">{t("merge.reverse-help")}</p>
              {items.map(({ id, file, reverse }) => (
                <Checkbox
                  key={id}
                  label={file.name}
                  isSelected={reverse}
                  isDisabled={job.isProcessing}
                  onChange={(isReversed) =>
                    setItems((current) =>
                      current.map((item) => (item.id === id ? { ...item, reverse: isReversed } : item)),
                    )
                  }
                />
              ))}
            </fieldset>
          )}
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
