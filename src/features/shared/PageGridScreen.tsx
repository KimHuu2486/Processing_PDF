import { CheckCheck, ListChecks, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import { FileName } from "../../ui/files/FileName";
import { PageGridLayout } from "../../ui/layouts/PageGridLayout";
import { ToolHeader, type ToolHistory } from "../../ui/layouts/ToolHeader";
import { PageGrid, type GridPage, type PageGridProps } from "../../ui/pages/PageGrid";
import type { SelectionAction } from "../../ui/pages/SelectionBar";
import { SelectPagesDialog } from "../../ui/pages/SelectPagesDialog";
import type { MenuSectionData } from "../../ui/primitives/Menu";
import { useStrings } from "../../ui/uiContext";
import { CaughtDrops } from "./CaughtDrops";
import { JobAction, type JobActionProps } from "./JobAction";
import { OutputNameField } from "./OutputNameField";
import { PageThumbnail } from "./PageThumbnail";
import { StartOverDialog } from "./StartOverDialog";
import { ToolFiles } from "./ToolFiles";
import { ToolPage } from "./ToolPage";
import type { PageGridInput } from "./usePageGrid";
import type { OutputName } from "./useOutputName";
import { useFullScreenMenu, useToolHeader } from "./useToolHeader";

export interface ScreenPage extends GridPage {
  /** Zero-based page of the file. A blank page has the size of this page. */
  pageIndex: number;
  isBlank?: boolean;
}

export interface PageGridScreenProps
  extends Pick<PageGridProps, "onMove" | "onDelete" | "onRotate">,
    Omit<JobActionProps, "tool"> {
  tool: ToolManifest;
  input: PageGridInput;
  pages: readonly ScreenPage[];
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: ReadonlySet<string>) => void;
  /** Added to the buttons that select pages and clear the selection. */
  actions: readonly SelectionAction[];
  history?: ToolHistory;
  menu?: readonly MenuSectionData[];
  name: OutputName;
  /** Options besides the file name. */
  settings?: ReactNode;
}

const NO_SECTIONS: readonly MenuSectionData[] = [];

/** The whole screen of a tool that selects or orders pages, from the file picker to the result. */
export function PageGridScreen({
  tool,
  input,
  pages,
  selected,
  onSelectedChange,
  onMove,
  onDelete,
  onRotate,
  actions,
  history,
  menu: sections = NO_SECTIONS,
  name,
  settings,
  ...action
}: PageGridScreenProps) {
  const { text } = useI18n();
  const strings = useStrings();
  const [dialog, setDialog] = useState<"select" | "start-over" | null>(null);
  const { source, admission, document, error, aspects, learnAspect } = input;
  const { job, onStartOver, status } = action;
  const header = useToolHeader(tool);
  const menu = useFullScreenMenu(sections, () =>
    job.isUnsaved ? setDialog("start-over") : onStartOver(),
  );
  const gridPages = useMemo(
    () => pages.map((page) => ({ ...page, aspect: aspects[page.pageIndex] })),
    [pages, aspects],
  );

  if (!source) {
    return (
      <ToolPage tool={tool} isEmpty action={null}>
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={false} />
      </ToolPage>
    );
  }

  const count = pages.filter(({ id }) => selected.has(id)).length;
  const selecting: SelectionAction[] =
    count === 0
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
            onAction: () => onSelectedChange(new Set(pages.map(({ id }) => id))),
          },
        ]
      : [
          {
            id: "clear",
            label: strings.pages.clear(count),
            icon: X,
            onAction: () => onSelectedChange(new Set()),
          },
        ];
  const closeDialog = () => setDialog(null);

  return (
    <>
      <CaughtDrops />
      <PageGridLayout
        header={<ToolHeader {...header} menu={menu} history={history} />}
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
            onSelectedChange={onSelectedChange}
            onMove={onMove}
            onRotate={onRotate}
            onDelete={onDelete}
            renderPage={({ pageIndex, isBlank }, { width }) =>
              document &&
              !isBlank && (
                <PageThumbnail
                  document={document}
                  pageIndex={pageIndex}
                  width={width}
                  onAspect={learnAspect}
                />
              )
            }
          />
        }
        selectionActions={[...selecting, ...actions]}
        settings={
          <>
            {settings}
            <OutputNameField name={name} isDisabled={job.isProcessing} />
          </>
        }
        action={
          <JobAction
            {...action}
            tool={tool}
            status={status ?? (error ? { tone: "error", text: text(error) } : undefined)}
          />
        }
      />
      <SelectPagesDialog
        isOpen={dialog === "select"}
        onOpenChange={closeDialog}
        pageCount={pages.length}
        onSelect={(numbers) => onSelectedChange(new Set(numbers.map((number) => pages[number - 1].id)))}
      />
      <StartOverDialog
        isOpen={dialog === "start-over"}
        onOpenChange={closeDialog}
        onConfirm={onStartOver}
      />
    </>
  );
}
