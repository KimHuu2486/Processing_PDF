import { CheckCheck, FilePlus, ListChecks, MoveRight, RotateCw, Trash2, X } from "lucide-react";
import { useState } from "react";

import { ActionBar } from "../action/ActionBar";
import { FileName } from "../files/FileName";
import { PageGridLayout } from "../layouts/PageGridLayout";
import { ToolHeader } from "../layouts/ToolHeader";
import { MoveDialog } from "../pages/MoveDialog";
import { PageGrid, type GridPage } from "../pages/PageGrid";
import { moveBlock } from "../pages/pageGridMath";
import type { SelectionAction } from "../pages/SelectionBar";
import { SelectPagesDialog } from "../pages/SelectPagesDialog";
import type { StatusLineProps } from "../primitives/StatusLine";
import { TextField } from "../primitives/TextField";
import { useStrings } from "../uiContext";
import { SamplePage } from "./SamplePage";
import { longName, pick, type Language } from "./text";

const makePages = (count: number): GridPage[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `page-${index + 1}`,
    original: index + 1,
    rotation: index === 6 ? 90 : 0,
  }));

export function GridScreen({
  language,
  pageCount,
  initiallySelected = [],
}: {
  language: Language;
  pageCount: number;
  initiallySelected?: number[];
}) {
  const t = pick(language);
  const strings = useStrings();
  const [history, setHistory] = useState(() => ({
    past: [] as GridPage[][],
    present: makePages(pageCount),
    future: [] as GridPage[][],
  }));
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(initiallySelected.map((page) => `page-${page}`)),
  );
  const [dialog, setDialog] = useState<"move" | "select" | null>(null);
  const [status, setStatus] = useState<StatusLineProps>();
  const [name, setName] = useState(t("Hợp đồng_sắp xếp", "Contract_organized"));
  const pages = history.present;

  const change = (next: GridPage[]) =>
    setHistory((old) => ({ past: [...old.past, old.present], present: next, future: [] }));
  const undo = () => {
    setStatus(undefined);
    setHistory((old) => {
      const last = old.past.at(-1);
      return last
        ? { past: old.past.slice(0, -1), present: last, future: [old.present, ...old.future] }
        : old;
    });
  };
  const redo = () =>
    setHistory((old) => {
      const [next, ...rest] = old.future;
      return next ? { past: [...old.past, old.present], present: next, future: rest } : old;
    });

  const rotate = (ids: readonly string[]) =>
    change(
      pages.map((page) =>
        ids.includes(page.id) ? { ...page, rotation: ((page.rotation ?? 0) + 90) % 360 } : page,
      ),
    );
  const remove = (ids: readonly string[]) => {
    if (ids.length === pages.length) {
      setStatus({ tone: "error", text: t("Cần giữ lại ít nhất một trang.", "Keep at least one page.") });
      return;
    }
    change(pages.filter((page) => !ids.includes(page.id)));
    setSelected(new Set());
    setStatus({
      text: t(`Đã xóa ${ids.length} trang.`, `${ids.length} pages deleted.`),
      action: { label: strings.undo, onAction: undo },
    });
  };
  const move = (ids: readonly string[], index: number) => change(moveBlock(pages, new Set(ids), index));
  const insert = () => {
    const at = Math.max(-1, ...pages.map((page, index) => (selected.has(page.id) ? index : -1))) + 1;
    change([...pages.slice(0, at), { id: crypto.randomUUID() }, ...pages.slice(at)]);
  };

  const ids = pages.filter((page) => selected.has(page.id)).map((page) => page.id);
  const insertAction = { id: "insert", label: t("Chèn", "Insert"), icon: FilePlus, onAction: insert };
  const actions: SelectionAction[] =
    ids.length === 0
      ? [
          { id: "pages", label: strings.pages.selectPages, icon: ListChecks, onAction: () => setDialog("select") },
          {
            id: "all",
            label: strings.pages.selectAll,
            icon: CheckCheck,
            onAction: () => setSelected(new Set(pages.map((page) => page.id))),
          },
          insertAction,
        ]
      : [
          { id: "clear", label: strings.pages.clear(ids.length), icon: X, onAction: () => setSelected(new Set()) },
          { id: "move", label: t("Di chuyển", "Move"), icon: MoveRight, onAction: () => setDialog("move") },
          { id: "rotate", label: t("Xoay", "Rotate"), icon: RotateCw, onAction: () => rotate(ids) },
          insertAction,
          { id: "delete", label: t("Xóa", "Delete"), icon: Trash2, tone: "danger", onAction: () => remove(ids) },
        ];

  return (
    <>
      <PageGridLayout
        header={
          <ToolHeader
            title={t("Sắp xếp trang", "Organize pages")}
            history={{
              canUndo: history.past.length > 0,
              canRedo: history.future.length > 0,
              onUndo: undo,
              onRedo: redo,
            }}
            menu={[
              {
                id: "more",
                items: [
                  {
                    id: "reverse",
                    label: t("Đảo ngược thứ tự", "Reverse order"),
                    onAction: () => change([...pages].reverse()),
                  },
                  { id: "keys", label: t("Phím tắt", "Keyboard shortcuts") },
                  { id: "pin", label: strings.pin },
                ],
              },
            ]}
          />
        }
        summary={
          <span className="flex min-w-0 gap-3">
            <FileName name={longName(language)} />
            <span className="shrink-0 tabular-nums">{strings.rangeCount(pages.length)}</span>
          </span>
        }
        grid={
          <PageGrid
            pages={pages}
            selected={selected}
            onSelectedChange={setSelected}
            onMove={move}
            onDelete={remove}
            onRotate={rotate}
            renderPage={(page) => (page.original ? <SamplePage number={page.original} /> : null)}
          />
        }
        selectionActions={actions}
        settings={
          <TextField label={t("Tên tệp", "File name")} value={name} onChange={setName} suffix=".pdf" />
        }
        action={
          <ActionBar
            state={{
              kind: "ready",
              action: { label: t("Lưu PDF", "Save PDF"), onAction: () => undefined },
              status,
            }}
          />
        }
      />
      <MoveDialog
        isOpen={dialog === "move"}
        onOpenChange={() => setDialog(null)}
        pageCount={pages.length}
        onMove={(after) => move(ids, after)}
      />
      <SelectPagesDialog
        isOpen={dialog === "select"}
        onOpenChange={() => setDialog(null)}
        pageCount={pages.length}
        onSelect={(numbers) => setSelected(new Set(numbers.map((number) => pages[number - 1]!.id)))}
      />
    </>
  );
}
