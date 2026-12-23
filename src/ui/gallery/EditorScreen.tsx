import { Image, Link, MousePointer2, PenLine, Shapes, Type } from "lucide-react";
import { useState } from "react";

import { EditorLayout } from "../layouts/EditorLayout";
import { ToolHeader } from "../layouts/ToolHeader";
import { Button } from "../primitives/Button";
import { NumberField } from "../primitives/NumberField";
import { Segmented } from "../primitives/Segmented";
import { SamplePage } from "./SamplePage";
import { longName, pick, type Language } from "./text";

export function EditorScreen({
  language,
  hasSelection = false,
}: {
  language: Language;
  hasSelection?: boolean;
}) {
  const t = pick(language);
  const [tool, setTool] = useState("select");
  const [isSelected, setSelected] = useState(hasSelection);
  const [zoom, setZoom] = useState(100);
  const [size, setSize] = useState(12);
  const [x, setX] = useState(24);
  const [align, setAlign] = useState<"left" | "center" | "right">("left");

  return (
    <EditorLayout
      header={
        <ToolHeader
          title={t("Sửa PDF", "Edit PDF")}
          documentName={longName(language)}
          history={{ canUndo: true, canRedo: false, onUndo: () => undefined, onRedo: () => undefined }}
          action={<Button variant="primary">{t("Lưu PDF", "Save PDF")}</Button>}
        />
      }
      tools={[
        { id: "select", label: t("Chọn", "Select"), icon: MousePointer2 },
        { id: "text", label: t("Chữ", "Text"), icon: Type },
        { id: "image", label: t("Ảnh", "Image"), icon: Image },
        { id: "shape", label: t("Hình", "Shape"), icon: Shapes },
        { id: "link", label: t("Liên kết", "Link"), icon: Link },
        { id: "draw", label: t("Vẽ", "Draw"), icon: PenLine },
      ]}
      activeTool={tool}
      onToolChange={setTool}
      thumbnails={
        <ol className="grid grid-cols-3 gap-3 md:grid-cols-5 lg:grid-cols-1">
          {[1, 2, 3, 4, 5, 6].map((number) => (
            <li key={number} className="text-center text-xs text-text-2">
              <button
                type="button"
                aria-label={t(`Trang ${number}`, `Page ${number}`)}
                aria-current={number === 3 ? "page" : undefined}
                className="block w-full cursor-pointer overflow-hidden rounded-sm ring-1 ring-border aria-[current]:ring-3 aria-[current]:ring-select"
              >
                <SamplePage number={number} />
              </button>
              {number}
            </li>
          ))}
        </ol>
      }
      properties={
        isSelected
          ? {
              title: t("Chữ", "Text"),
              onClose: () => setSelected(false),
              content: (
                <div className="grid gap-4">
                  <NumberField label={t("Cỡ chữ", "Font size")} value={size} onChange={setSize} min={4} max={200} />
                  <Segmented
                    label={t("Căn lề", "Alignment")}
                    value={align}
                    onChange={setAlign}
                    options={[
                      { id: "left", label: t("Trái", "Left") },
                      { id: "center", label: t("Giữa", "Center") },
                      { id: "right", label: t("Phải", "Right") },
                    ]}
                  />
                  <NumberField label={t("X (mm)", "X (mm)")} value={x} onChange={setX} max={210} />
                </div>
              ),
            }
          : null
      }
      page={{ current: 3, count: 24 }}
      zoom={{
        percent: zoom,
        onZoomIn: () => setZoom((old) => Math.min(400, old + 25)),
        onZoomOut: () => setZoom((old) => Math.max(25, old - 25)),
      }}
    >
      <div className="flex min-h-full min-w-full items-start justify-center p-4 md:p-8">
        <div className="shrink-0 ring-1 ring-border" style={{ width: `min(100%, ${zoom * 5.6}px)` }}>
          <SamplePage number={3} />
        </div>
      </div>
    </EditorLayout>
  );
}
