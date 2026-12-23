import { CheckCheck, ListChecks, MoveRight, RotateCw, Trash2, Undo, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import type { PageRotation } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { FileName } from "../../ui/files/FileName";
import { PageGridLayout } from "../../ui/layouts/PageGridLayout";
import { ToolHeader } from "../../ui/layouts/ToolHeader";
import { MoveDialog } from "../../ui/pages/MoveDialog";
import { PageGrid } from "../../ui/pages/PageGrid";
import { moveBlock } from "../../ui/pages/pageGridMath";
import type { SelectionAction } from "../../ui/pages/SelectionBar";
import { SelectPagesDialog } from "../../ui/pages/SelectPagesDialog";
import type { StatusLineProps } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "../shared/CaughtDrops";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { StartOverDialog } from "../shared/StartOverDialog";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useHistory } from "../shared/useHistory";
import { useMainFocus } from "../shared/useMainFocus";
import { useOutputName } from "../shared/useOutputName";
import { usePdfDocument } from "../shared/usePdfDocument";
import { usePdfSource } from "../shared/usePdfSource";
import { useFullScreenMenu, useToolHeader } from "../shared/useToolHeader";
import { useToolJob } from "../shared/useToolJob";
import { organizeOperation, type OrganizeInput, type OrganizeMessages } from "./operation";
import { PageThumbnail } from "./PageThumbnail";
import tool from "./tool";

const execution: Execution<OrganizeInput> = { kind: "local", local: organizeOperation };

interface Page {
  id: string;
  pageIndex: number;
  rotation: PageRotation;
}

const makePages = (count: number): readonly Page[] =>
  Array.from({ length: count }, (_, pageIndex) => ({ id: `page-${pageIndex}`, pageIndex, rotation: 0 }));

export default function OrganizeTool() {
  const { t, text } = useI18n<OrganizeMessages>();
  const strings = useStrings();
  const history = useHistory<readonly Page[]>([]);
  const pages = history.present;
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<StatusLineProps>();
  const [dialog, setDialog] = useState<"move" | "select" | "start-over" | null>(null);
  const [aspects, setAspects] = useState<Readonly<Record<number, number>>>({});
  const { source, admission, close } = usePdfSource(({ pageCount }) => {
    history.reset(makePages(pageCount));
    setSelected(new Set());
    setStatus(undefined);
    setAspects({});
  });
  const preview = usePdfDocument(source?.file ?? null);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_organized"));
  const isEdited =
    source !== null &&
    (pages.length !== source.pageCount ||
      pages.some(({ pageIndex, rotation }, index) => pageIndex !== index || rotation !== 0));
  const job = useToolJob(execution, { changes: [pages, name.fileName], hasEdits: isEdited });
  const isLocked = job.isProcessing;
  useMainFocus(source);

  const learnAspect = useCallback(
    (pageIndex: number, aspect: number) =>
      setAspects((known) => (known[pageIndex] === aspect ? known : { ...known, [pageIndex]: aspect })),
    [],
  );
  const gridPages = useMemo(
    () => pages.map((page) => ({ ...page, original: page.pageIndex + 1, aspect: aspects[page.pageIndex] })),
    [pages, aspects],
  );
  const ids = pages.filter(({ id }) => selected.has(id)).map(({ id }) => id);

  function change(next: readonly Page[]) {
    // A running job already has its pages.
    if (isLocked) return;
    setStatus(undefined);
    history.change(next);
  }

  function undo() {
    setStatus(undefined);
    history.undo();
  }

  const move = (moved: readonly string[], index: number) => change(moveBlock(pages, new Set(moved), index));

  const rotate = (turned: readonly string[]) =>
    change(
      pages.map((page) =>
        turned.includes(page.id)
          ? { ...page, rotation: ((page.rotation + 90) % 360) as PageRotation }
          : page,
      ),
    );

  function remove(removed: readonly string[]) {
    if (isLocked) return;
    if (removed.length === pages.length) {
      setStatus({ tone: "error", text: t("organize.error.last-page") });
      return;
    }
    change(pages.filter(({ id }) => !removed.includes(id)));
    setSelected(new Set());
    setStatus({
      text: t("organize.deleted", { count: removed.length }),
      action: { label: strings.undo, onAction: undo },
    });
  }

  function startOver() {
    close();
    history.reset([]);
    setSelected(new Set());
    setStatus(undefined);
    name.reset();
    job.reset();
  }

  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(
    [
      {
        id: "pages",
        items: [
          {
            id: "restore",
            label: t("organize.restore"),
            icon: Undo,
            isDisabled: !isEdited || isLocked,
            onAction: () => source && change(makePages(source.pageCount)),
          },
        ],
      },
    ],
    () => (job.isUnsaved ? setDialog("start-over") : startOver()),
  );

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
      </ToolPage>
    );
  }

  const actions: SelectionAction[] =
    ids.length === 0
      ? [
          {
            id: "select",
            label: strings.pages.selectPages,
            icon: ListChecks,
            onAction: () => setDialog("select"),
          },
          {
            id: "all",
            label: strings.pages.selectAll,
            icon: CheckCheck,
            onAction: () => setSelected(new Set(pages.map(({ id }) => id))),
          },
        ]
      : [
          {
            id: "clear",
            label: strings.pages.clear(ids.length),
            icon: X,
            onAction: () => setSelected(new Set()),
          },
          {
            id: "move",
            label: t("organize.move"),
            icon: MoveRight,
            isDisabled: isLocked,
            onAction: () => setDialog("move"),
          },
          {
            id: "rotate",
            label: t("organize.rotate"),
            icon: RotateCw,
            isDisabled: isLocked,
            onAction: () => rotate(ids),
          },
          {
            id: "delete",
            label: t("organize.delete"),
            icon: Trash2,
            tone: "danger",
            isDisabled: isLocked,
            onAction: () => remove(ids),
          },
        ];

  const closeDialog = () => setDialog(null);
  return (
    <>
      <CaughtDrops />
      <PageGridLayout
        header={
          <ToolHeader
            {...header}
            menu={menu}
            history={{
              canUndo: history.canUndo && !isLocked,
              canRedo: history.canRedo && !isLocked,
              onUndo: undo,
              onRedo: () => {
                setStatus(undefined);
                history.redo();
              },
            }}
          />
        }
        summary={
          <span className="flex min-w-0 gap-3">
            <FileName name={source.file.name} />
            <span className="shrink-0 tabular-nums">{strings.rangeCount(pages.length)}</span>
          </span>
        }
        grid={
          <PageGrid
            pages={gridPages}
            selected={selected}
            onSelectedChange={setSelected}
            onMove={move}
            onRotate={rotate}
            onDelete={remove}
            renderPage={({ pageIndex }, { width }) =>
              preview.document && (
                <PageThumbnail
                  document={preview.document}
                  pageIndex={pageIndex}
                  width={width}
                  onAspect={learnAspect}
                />
              )
            }
          />
        }
        selectionActions={actions}
        settings={<OutputNameField name={name} isDisabled={isLocked} />}
        action={
          <JobAction
            tool={tool}
            job={job}
            label={t("organize.submit")}
            status={status ?? (preview.error ? { tone: "error", text: text(preview.error) } : undefined)}
            onRun={() =>
              job.run({
                file: toInputFile(source),
                pages: pages.map(({ pageIndex, rotation }) => ({ pageIndex, rotation })),
                outputName: name.fileName,
              })
            }
            doneTitle={t("organize.done", { count: pages.length })}
            onStartOver={startOver}
          />
        }
      />
      <MoveDialog
        isOpen={dialog === "move"}
        onOpenChange={closeDialog}
        pageCount={pages.length}
        onMove={(after) => move(ids, after)}
      />
      <SelectPagesDialog
        isOpen={dialog === "select"}
        onOpenChange={closeDialog}
        pageCount={pages.length}
        onSelect={(numbers) => setSelected(new Set(numbers.map((number) => pages[number - 1].id)))}
      />
      <StartOverDialog
        isOpen={dialog === "start-over"}
        onOpenChange={closeDialog}
        onConfirm={startOver}
      />
    </>
  );
}
