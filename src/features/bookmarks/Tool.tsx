import { Plus } from "lucide-react";
import { useRef, useState, type Ref } from "react";

import { readDataOutput } from "../../pdf/jobData";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Button } from "../../ui/primitives/Button";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { useStrings } from "../../ui/uiContext";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useFileReading } from "../shared/useFileReading";
import { useHistory } from "../shared/useHistory";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { BookmarkForm } from "./BookmarkForm";
import { BookmarkRows } from "./BookmarkRows";
import { flatten, insertAfter, parentsOf, remove, toTree, type BookmarkItem } from "./bookmarkItems";
import {
  readBookmarksOperation,
  writeBookmarksOperation,
  type BookmarkList,
  type BookmarksMessages,
  type WriteBookmarksInput,
} from "./operation";
import tool from "./tool";

const execution: Execution<WriteBookmarksInput> = { kind: "local", local: writeBookmarksOperation };

/** Long lists open with only their top level, which keeps them quick and easy to scan. */
const OPEN_UP_TO = 100;

interface Opened {
  readonly list: BookmarkList;
  readonly items: readonly BookmarkItem[];
}

export default function BookmarksTool() {
  const { t, text } = useI18n<BookmarksMessages>();
  const strings = useStrings();
  const { source, admission, close } = usePdfSource();
  const reading = useFileReading(readBookmarksOperation, source?.file ?? null, readDataOutput<BookmarkList>);
  const [opened, setOpened] = useState<Opened | null>(null);
  const history = useHistory<readonly BookmarkItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newId, setNewId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [removedCount, setRemovedCount] = useState(0);
  const checks = useFieldChecks();
  const addButton = useRef<HTMLButtonElement | null>(null);

  // A new reading replaces everything that belonged to the file before.
  if (reading.data !== (opened?.list ?? null)) {
    const items = flatten(reading.data?.bookmarks ?? []);
    setOpened(reading.data && { list: reading.data, items });
    history.reset(items);
    setSelectedId(null);
    setRemovedCount(0);
    setCollapsed(new Set(items.length > OPEN_UP_TO ? items.map(({ id }) => id) : []));
    checks.reset();
  }

  const items = history.present;
  const selected = items.findIndex(({ id }) => id === selectedId);
  const isChanged = opened !== null && items !== opened.items;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_bookmarks"));
  const job = useToolJob(execution, { changes: [source, items, name.fileName], hasEdits: isChanged });
  const isLocked = job.isProcessing;

  function change(next: readonly BookmarkItem[], group?: string) {
    setRemovedCount(0);
    history.change(next, group);
    // An entry moved into a collapsed one would disappear while it is being edited.
    const index = next.findIndex(({ id }) => id === selectedId);
    const parents = index < 0 ? [] : parentsOf(next, index);
    if (parents.some((id) => collapsed.has(id))) {
      setCollapsed(new Set([...collapsed].filter((id) => !parents.includes(id))));
    }
  }

  function select(id: string | null) {
    checks.reset();
    setNewId(null);
    setSelectedId(id === selectedId ? null : id);
  }

  function add() {
    const near = items[selected] ?? items.at(-1);
    const added = insertAfter(items, selected, { title: "", pageIndex: near?.content.pageIndex ?? 0 });
    change(added.items);
    checks.reset();
    setSelectedId(added.item.id);
    setNewId(added.item.id);
  }

  function removeSelected() {
    const next = remove(items, selected);
    change(next);
    setRemovedCount(items.length - next.length);
    select(null);
    // The button that was pressed is gone.
    addButton.current?.focus();
  }

  function toggle(id: string) {
    const next = new Set(collapsed);
    if (!next.delete(id)) {
      next.add(id);
      select(null);
    }
    setCollapsed(next);
  }

  function step(go: () => void) {
    setRemovedCount(0);
    checks.reset();
    go();
  }

  function startOver() {
    close();
    name.reset();
    job.reset();
  }

  function missing() {
    if (checks.hasProblem) return t("bookmarks.check-page");
    if (items.some(({ content }) => !content.title.trim())) return t("bookmarks.name-all");
    return isChanged ? undefined : t("bookmarks.no-change");
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      history={{
        canUndo: history.canUndo && !isLocked,
        canRedo: history.canRedo && !isLocked,
        onUndo: () => step(history.undo),
        onRedo: () => step(history.redo),
      }}
      action={
        opened && (
          <JobAction
            tool={tool}
            job={job}
            label={t("bookmarks.submit")}
            missing={missing()}
            onRun={() =>
              source && job.run({ file: toInputFile(source), bookmarks: toTree(items), outputName: name.fileName })
            }
            doneTitle={
              items.length > 0 ? t("bookmarks.done", { count: items.length }) : t("bookmarks.done-empty")
            }
            onStartOver={startOver}
          />
        )
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
        {reading.isReading && <StatusLine text={t("bookmarks.reading")} />}
        {reading.error && <StatusLine tone="error" text={text(reading.error.message)} />}
      </div>
      {source && opened && (
        <>
          <div className="grid min-w-0 gap-2">
            {items.length > 0 ? (
              <BookmarkRows
                items={items}
                selectedId={selectedId}
                collapsed={collapsed}
                onSelect={select}
                onToggle={toggle}
                form={
                  selected >= 0 && (
                    <BookmarkForm
                      file={source.file}
                      pageCount={opened.list.pageCount}
                      items={items}
                      index={selected}
                      onChange={change}
                      onRemove={removeSelected}
                      onTypedPage={checks.watch("page")}
                      isNew={newId === selectedId}
                      isDisabled={isLocked}
                    />
                  )
                }
              />
            ) : (
              <p className="text-text-2">{t("bookmarks.empty")}</p>
            )}
            {removedCount > 0 && (
              <StatusLine
                text={t("bookmarks.removed", { count: removedCount })}
                action={{ label: strings.undo, onAction: () => step(history.undo) }}
              />
            )}
            <Button
              ref={addButton as Ref<HTMLButtonElement | HTMLAnchorElement>}
              icon={Plus}
              onPress={add}
              isDisabled={isLocked}
              className="w-full md:w-auto md:justify-self-start"
            >
              {t("bookmarks.add")}
            </Button>
          </div>
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
