import { useState } from "react";

import { ActionBar, type ActionBarState } from "../action/ActionBar";
import { FileList, type FileListItem } from "../files/FileList";
import { FilePicker } from "../files/FilePicker";
import { SimpleToolLayout } from "../layouts/SimpleToolLayout";
import { formatBytes } from "../lib/format";
import { Segmented } from "../primitives/Segmented";
import { TextField } from "../primitives/TextField";
import { AppHeader } from "../shell/AppHeader";
import { Footer } from "../shell/Footer";
import { useStrings } from "../uiContext";
import { galleryLinks, galleryMenu } from "./galleryMenu";
import { SamplePage } from "./SamplePage";
import { longName, pick, type Language } from "./text";
import { galleryTools } from "./tools";

export function SimpleScreen({
  language,
  state,
}: {
  language: Language;
  state: "empty" | "files" | "batch";
}) {
  const t = pick(language);
  const strings = useStrings();
  const pages = (count: number) => strings.rangeCount(count);
  const [isPinned, setPinned] = useState(false);
  const [mode, setMode] = useState<"append" | "mix">("append");
  const [name, setName] = useState(t("Hợp đồng_gộp", "Contract_merged"));
  const [items, setItems] = useState<FileListItem[]>(() => {
    if (state === "empty") return [];
    const isBatch = state === "batch";
    return [
      {
        id: "a",
        name: longName(language),
        detail: isBatch ? t("Đã nén, 1,2 MB", "Compressed, 1.2 MB") : `${pages(8)}, ${formatBytes(3_300_000, language)}`,
        isDone: isBatch,
        thumbnail: <SamplePage number={5} />,
      },
      {
        id: "b",
        name: t("Phụ lục.pdf", "Appendix.pdf"),
        detail: `${pages(12)}, ${formatBytes(4_100_000, language)}`,
        problem: isBatch ? t("Tệp có mật khẩu. Nhập mật khẩu để mở.", "This file has a password. Enter it to open the file.") : undefined,
        thumbnail: <SamplePage number={1} />,
      },
      {
        id: "c",
        name: t("Biên bản bàn giao.pdf", "Handover minutes.pdf"),
        detail: isBatch ? t("Đang chờ đến lượt", "Waiting for a turn") : `${pages(4)}, ${formatBytes(1_200_000, language)}`,
        thumbnail: <SamplePage number={3} />,
      },
    ];
  });

  const isEmpty = items.length === 0;
  const action: ActionBarState = {
    kind: "ready",
    action: { label: t("Gộp PDF", "Merge PDF"), onAction: () => undefined },
    missing:
      items.length < 2
        ? t("Thêm ít nhất một tệp nữa để gộp.", "Add at least one more file to merge.")
        : undefined,
  };

  return (
    <>
      <AppHeader menu={galleryMenu(language)} tools={galleryTools(language)} />
      <SimpleToolLayout
        title={t("Gộp PDF", "Merge PDF")}
        description={t(
          "Ghép nhiều tệp PDF theo thứ tự bạn chọn",
          "Combine PDF files in the order you choose",
        )}
        isEmpty={isEmpty}
        summary={t(`${items.length} tệp, 24 trang, 8,2\u00a0MB`, `${items.length} files, 24 pages, 8.2\u00a0MB`)}
        pin={{ isPinned, onChange: setPinned }}
        action={!isEmpty && <ActionBar state={action} />}
      >
        <div className="grid min-w-0 gap-2">
          {!isEmpty && (
            <FileList
              items={items}
              onMove={(from, to) =>
                setItems((old) => {
                  const next = [...old];
                  next.splice(to, 0, ...next.splice(from, 1));
                  return next;
                })
              }
              onRemove={(id) => setItems((old) => old.filter((item) => item.id !== id))}
            />
          )}
          <FilePicker
            key={isEmpty ? "empty" : "files"}
            isCollapsed={!isEmpty}
            multiple
            accept={[".pdf", "application/pdf"]}
            maxBytes={100 * 1024 * 1024}
            limits={t("Tệp PDF, tối đa 100\u00a0MB mỗi tệp", "PDF files, up to 100\u00a0MB each")}
            describeRejection={({ file, reason }) =>
              reason === "size"
                ? t(`${file.name} nặng ${formatBytes(file.size, "vi")}. Giới hạn là 100\u00a0MB.`, `${file.name} is ${formatBytes(file.size, "en")}. The limit is 100\u00a0MB.`)
                : t(`${file.name} không phải tệp PDF. Hãy chọn tệp khác.`, `${file.name} is not a PDF. Choose another file.`)
            }
            onFiles={(files) =>
              setItems((old) => [
                ...old,
                ...files.map((file) => ({
                  id: crypto.randomUUID(),
                  name: file.name,
                  detail: formatBytes(file.size, language),
                })),
              ])
            }
          />
        </div>
        {!isEmpty && (
          <>
            <Segmented
              label={t("Cách ghép", "How to combine")}
              value={mode}
              onChange={setMode}
              options={[
                { id: "append", label: t("Nối tiếp", "One after another") },
                { id: "mix", label: t("Xen kẽ trang", "Alternate pages") },
              ]}
            />
            <TextField label={t("Tên tệp", "File name")} value={name} onChange={setName} suffix=".pdf" />
          </>
        )}
      </SimpleToolLayout>
      <Footer links={galleryLinks(language)} />
    </>
  );
}
