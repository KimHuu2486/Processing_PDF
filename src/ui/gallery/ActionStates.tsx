import { useMemo, useState } from "react";

import { ActionBar, type ActionBarState } from "../action/ActionBar";
import { AppHeader } from "../shell/AppHeader";
import { galleryMenu } from "./galleryMenu";
import { longName, pick, type Language } from "./text";
import { galleryTools } from "./tools";

const nothing = () => undefined;

export function ActionStates({ language }: { language: Language }) {
  const t = pick(language);
  const [openedAt] = useState(() => Date.now());
  const states = useMemo<[string, ActionBarState][]>(() => {
    const t = pick(language);
    const next = {
      label: t("Làm tiếp với tệp này", "Continue with this file"),
      items: galleryTools(language)
        .slice(0, 8)
        .map((tool) => ({ id: tool.id, label: tool.title, icon: tool.icon })),
    };
    const startOver = { label: t("Làm tệp khác", "Start with another file"), onAction: nothing };
    const file = longName(language);
    const useBrowser = { label: t("Xử lý trên máy này", "Use this device instead"), onAction: nothing };
    const waking = {
      kind: "waking" as const,
      title: t("Đang khởi động máy chủ", "Starting the server"),
      detail: t(
        "Thường mất khoảng 1 phút. Tệp chưa được gửi đi.",
        "This usually takes about a minute. Your file has not been sent.",
      ),
      onCancel: nothing,
      retry: { label: t("Thử lại", "Try again"), onAction: nothing },
      useBrowser,
    };
    return [
      [
        "ready",
        {
          kind: "ready",
          action: { label: t("Gộp PDF", "Merge PDF"), onAction: nothing },
          status: {
            text: t("Đã hủy. Tệp và tùy chọn vẫn còn.", "Cancelled. Your files and settings are still here."),
          },
        },
      ],
      [
        "processing",
        {
          kind: "processing",
          label: t("Đang gộp tệp 2 / 3", "Merging file 2 of 3"),
          value: 58,
          onCancel: nothing,
        },
      ],
      [
        "processing, unknown length",
        { kind: "processing", label: t("Đang lưu tệp", "Saving the file"), value: null, onCancel: nothing },
      ],
      [
        "done",
        {
          kind: "done",
          title: t("Đã gộp 3 tệp", "3 files merged"),
          detail: `${file}, ${t("8,1", "8.1")}\u00a0MB`,
          download: { label: t("Tải xuống", "Download"), href: "blob:x", fileName: file },
          next,
          startOver,
        },
      ],
      [
        "done, several files, from the server",
        {
          kind: "done",
          title: t("Đã tạo 3 tệp", "3 files created"),
          note: t("Tệp sẽ được xóa khỏi máy chủ sau 10 phút.", "Files are deleted from the server after 10 minutes."),
          deleteFromServer: { label: t("Xóa khỏi máy chủ ngay", "Delete from server now"), onAction: nothing },
          download: { label: t("Tải tất cả (ZIP)", "Download all (ZIP)"), href: "blob:z", fileName: "pdf.zip" },
          files: [1, 2, 3].map((part) => ({
            id: String(part),
            name: file.replace(".pdf", `_${part}.pdf`),
            detail: `${part}\u00a0MB`,
            href: `blob:${part}`,
          })),
          startOver,
        },
      ],
      [
        "partly done",
        {
          kind: "partial",
          title: t("Xong 4 tệp, 1 tệp bị lỗi", "4 files done, 1 failed"),
          failures: [
            { id: "1", name: file, reason: t("Tệp có mật khẩu. Nhập mật khẩu để mở.", "This file has a password. Enter it to open the file.") },
          ],
          retry: { label: t("Thử lại tệp lỗi", "Retry failed files"), onAction: nothing },
          download: { label: t("Tải tất cả (ZIP)", "Download all (ZIP)"), href: "blob:z", fileName: "pdf.zip" },
        },
      ],
      [
        "error",
        {
          kind: "error",
          title: t("Không mở được Phụ lục.pdf", "Cannot open Appendix.pdf"),
          detail: t("Tệp có mật khẩu. Nhập mật khẩu để mở.", "It has a password. Enter it to open the file."),
          actions: [
            { label: t("Nhập mật khẩu", "Enter password"), onAction: nothing },
            { label: t("Bỏ tệp", "Remove file"), onAction: nothing },
          ],
        },
      ],
      [
        "consent",
        {
          kind: "consent",
          text: t(
            "Việc này cần tải Hợp đồng.docx (2,4\u00a0MB) lên máy chủ của PDF Tools. Tệp được xóa sau khi xử lý, chậm nhất 10 phút.",
            "This needs to upload Contract.docx (2.4\u00a0MB) to the PDF Tools server. The file is deleted after processing, within 10 minutes at most.",
          ),
          learnMore: { label: t("Tìm hiểu thêm", "Learn more"), href: "#/privacy" },
          action: { label: t("Tải lên và chuyển sang PDF", "Upload and convert to PDF"), onAction: nothing },
          useBrowser,
        },
      ],
      ["server waking", { ...waking, startedAt: openedAt - 24_000 }],
      ["server waking, late", { ...waking, startedAt: openedAt - 95_000 }],
    ];
  }, [language, openedAt]);

  return (
    <>
      <AppHeader menu={galleryMenu(language)} tools={galleryTools(language)} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-192 px-4 py-6 md:px-6">
        <h1 className="mb-6 text-xl font-semibold">{t("Vùng thao tác", "Action area")}</h1>
        {states.map(([name, state]) => (
          <section key={name} aria-label={name} className="mb-6 border-t border-border pt-4">
            <p className="mb-3 text-sm text-text-2">{name}</p>
            <ActionBar state={state} />
          </section>
        ))}
      </main>
    </>
  );
}
