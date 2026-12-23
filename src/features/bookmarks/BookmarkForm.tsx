import { ArrowDown, ArrowUp, IndentDecrease, IndentIncrease, Trash2 } from "lucide-react";

import { useI18n } from "../../platform/i18n";
import { IconButton } from "../../ui/primitives/IconButton";
import { NumberField } from "../../ui/primitives/NumberField";
import { Switch } from "../../ui/primitives/Checkbox";
import { TextField } from "../../ui/primitives/TextField";
import { PagePreview } from "../shared/PagePreview";
import { indent, move, outdent, update, type BookmarkItem } from "./bookmarkItems";
import type { BookmarksMessages } from "./operation";

export interface BookmarkFormProps {
  file: File;
  pageCount: number;
  items: readonly BookmarkItem[];
  index: number;
  /** `group` joins changes, such as typing, into one step to undo. */
  onChange: (items: readonly BookmarkItem[], group?: string) => void;
  onRemove: () => void;
  onTypedPage: (value: number | null) => void;
  /** The entry was just added, so its name comes next. */
  isNew: boolean;
  isDisabled: boolean;
}

/** Everything that can be done with the selected entry, right below it. */
export function BookmarkForm({
  file,
  pageCount,
  items,
  index,
  onChange,
  onRemove,
  onTypedPage,
  isNew,
  isDisabled,
}: BookmarkFormProps) {
  const { t } = useI18n<BookmarksMessages>();
  const { id, content } = items[index];
  const { title, pageIndex, uri } = content;
  // The saved position belongs to the old page.
  const setPage = (page: number) =>
    onChange(update(items, index, { pageIndex: page - 1, view: undefined, uri: undefined }), `page ${id}`);
  const steps = [
    { label: t("bookmarks.move-up"), icon: ArrowUp, result: move(items, index, -1) },
    { label: t("bookmarks.move-down"), icon: ArrowDown, result: move(items, index, 1) },
    { label: t("bookmarks.outdent"), icon: IndentDecrease, result: outdent(items, index) },
    { label: t("bookmarks.indent"), icon: IndentIncrease, result: indent(items, index) },
  ];

  return (
    <div className="grid min-w-0 gap-4 border-t border-border bg-bg p-3">
      <TextField
        label={t("bookmarks.name")}
        value={title}
        onChange={(value) => onChange(update(items, index, { title: value }), `title ${id}`)}
        autoFocus={isNew}
        isDisabled={isDisabled}
      />
      <div className="flex flex-wrap">
        {steps.map(({ label, icon, result }) => (
          <IconButton
            key={label}
            label={label}
            icon={icon}
            isDisabled={isDisabled || result === items}
            onPress={() => onChange(result)}
          />
        ))}
        <IconButton
          label={t("bookmarks.remove")}
          icon={Trash2}
          isDisabled={isDisabled}
          onPress={onRemove}
          className="ml-auto"
        />
      </div>
      {uri && <p className="min-w-0 text-sm wrap-anywhere text-text-2">{t("bookmarks.opens-link", { uri })}</p>}
      <Switch
        label={t("bookmarks.opens-page")}
        isSelected={pageIndex !== null}
        onChange={(isOn) =>
          isOn ? setPage(1) : onChange(update(items, index, { pageIndex: null, view: undefined }))
        }
        isDisabled={isDisabled}
      />
      {pageIndex !== null && (
        <>
          <NumberField
            label={t("bookmarks.target")}
            value={pageIndex + 1}
            min={1}
            max={pageCount}
            allowDecimals={false}
            onChange={setPage}
            onTypedChange={onTypedPage}
            isDisabled={isDisabled}
          />
          <PagePreview file={file} page={pageIndex + 1} onPageChange={isDisabled ? undefined : setPage} maxHeight={320} />
        </>
      )}
    </div>
  );
}
