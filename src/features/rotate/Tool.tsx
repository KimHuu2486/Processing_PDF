import { RotateCcw, RotateCw } from "lucide-react";
import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import type { PageRotation } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { filePages } from "../shared/filePages";
import { toInputFile } from "../shared/inputFile";
import { PageGridScreen } from "../shared/PageGridScreen";
import { useHistory } from "../shared/useHistory";
import { useOutputName } from "../shared/useOutputName";
import { usePageGrid } from "../shared/usePageGrid";
import { useToolJob } from "../shared/useToolJob";
import { rotateOperation, type RotateInput, type RotateMessages } from "./operation";
import tool from "./tool";

const execution: Execution<RotateInput> = { kind: "local", local: rotateOperation };

/** Added clockwise turn of each page. */
type Turns = readonly PageRotation[];

export default function RotateTool() {
  const { t } = useI18n<RotateMessages>();
  const history = useHistory<Turns>([]);
  const turns = history.present;
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const input = usePageGrid(({ pageCount }) => {
    history.reset(Array.from({ length: pageCount }, () => 0));
    setSelected(new Set());
  });
  const { source } = input;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_rotated"));
  const turned = turns.flatMap((rotation, pageIndex) => (rotation === 0 ? [] : [{ pageIndex, rotation }]));
  const job = useToolJob(execution, { changes: [turns, name.fileName], hasEdits: turned.length > 0 });
  const isLocked = job.isProcessing;
  const pages = useMemo(
    () => filePages(turns.length).map((page) => ({ ...page, rotation: turns[page.pageIndex] })),
    [turns],
  );
  const hasSelection = pages.some(({ id }) => selected.has(id));

  /** Turns the given pages, or every page if there are none. */
  function rotate(ids: Iterable<string>, amount: 90 | 270) {
    if (isLocked) return;
    const chosen = new Set(ids);
    history.change(
      pages.map(({ id, rotation }) =>
        chosen.size === 0 || chosen.has(id) ? (((rotation + amount) % 360) as PageRotation) : rotation,
      ),
    );
  }

  function startOver() {
    input.close();
    history.reset([]);
    setSelected(new Set());
    name.reset();
    job.reset();
  }

  return (
    <PageGridScreen
      tool={tool}
      input={input}
      pages={pages}
      selected={selected}
      onSelectedChange={setSelected}
      onRotate={(ids) => rotate(ids, 90)}
      actions={[
        {
          id: "left",
          label: t("rotate.left"),
          icon: RotateCcw,
          isDisabled: isLocked,
          onAction: () => rotate(selected, 270),
        },
        {
          id: "right",
          label: t("rotate.right"),
          icon: RotateCw,
          isDisabled: isLocked,
          onAction: () => rotate(selected, 90),
        },
      ]}
      history={{
        canUndo: history.canUndo && !isLocked,
        canRedo: history.canRedo && !isLocked,
        onUndo: history.undo,
        onRedo: history.redo,
      }}
      name={name}
      job={job}
      label={t("rotate.submit")}
      missing={turned.length === 0 ? t("rotate.missing") : undefined}
      status={turned.length === 0 && !hasSelection ? { text: t("rotate.hint") } : undefined}
      onRun={() =>
        source && job.run({ file: toInputFile(source), pages: turned, outputName: name.fileName })
      }
      doneTitle={t("rotate.done", { count: turned.length })}
      onStartOver={startOver}
    />
  );
}
