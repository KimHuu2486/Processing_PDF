import type { Ref } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { ColorField } from "../../ui/primitives/ColorField";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { TextArea } from "../../ui/primitives/TextArea";
import { BoxFields } from "../shared/editor/BoxFields";
import type { Box, Size } from "../shared/editor/boxMath";
import { INK_MINIMUM, type Mark, type Markup, type Style } from "./marks";
import type { AnnotateMessages } from "./operation";

export type Tool = Markup | "ink" | "note";
export type Target = "text" | "area";

function StyleFields({ style, kind, onChange }: { style: Style; kind: Tool; onChange: (patch: Partial<Style>, field: string) => void }) {
  const { t } = useI18n<AnnotateMessages>();
  return (
    <>
      <ColorField label={t("annotate.color")} value={style.color} onChange={(color) => onChange({ color }, "color")} />
      {kind === "ink" && (
        <NumberField
          label={t("annotate.thickness")} value={Math.round(style.thickness * 100) / 100} min={0.5} max={40}
          onChange={(thickness) => onChange({ thickness }, "thickness")}
        />
      )}
      {kind !== "note" && (
        <NumberField
          label={t("annotate.opacity")} value={Math.round(style.opacity * 100)} min={5} max={100}
          onChange={(value) => onChange({ opacity: value / 100 }, "opacity")}
        />
      )}
    </>
  );
}

export interface StartPanelProps {
  tool: Tool;
  style: Style;
  onStyleChange: (patch: Partial<Style>) => void;
  target: Target;
  onTargetChange: (target: Target) => void;
  /** Null while the page is read. */
  hasText: boolean | null;
  onSearch: () => void;
  onAddInMiddle: () => void;
}

/** What the active tool does, how the next marks look, and the ways without dragging. */
export function StartPanel({ tool, style, onStyleChange, target, onTargetChange, hasText, onSearch, onAddInMiddle }: StartPanelProps) {
  const { t } = useI18n<AnnotateMessages>();
  const isMarkup = tool !== "ink" && tool !== "note";
  const isArea = isMarkup && (target === "area" || hasText === false);
  const hint = tool === "ink" ? "ink" : tool === "note" ? "note" : hasText === false ? "no-text" : isArea ? "area" : "text";
  return (
    <>
      {isMarkup && hasText === null ? <StatusLine text={t("annotate.reading-text")} /> : <p>{t(`annotate.start.${hint}`)}</p>}
      {isMarkup && hasText && (
        <Segmented
          label={t("annotate.target")}
          value={target}
          onChange={onTargetChange}
          options={(["text", "area"] as const).map((id) => ({ id, label: t(`annotate.target.${id}`) }))}
        />
      )}
      {tool !== "ink" && (
        <div className="flex flex-wrap gap-2">
          {isMarkup && !isArea && <Button onPress={onSearch}>{t("annotate.find")}</Button>}
          {(isArea || tool === "note") && (
            <Button onPress={onAddInMiddle}>{t(tool === "note" ? "annotate.add-note" : "annotate.add-area")}</Button>
          )}
        </div>
      )}
      <StyleFields style={style} kind={tool} onChange={onStyleChange} />
    </>
  );
}

export interface MarkPanelProps {
  mark: Mark;
  page: Size;
  onChange: (patch: Partial<Style> | { contents: string }, group: string) => void;
  onPlace: (box: Box) => void;
  onRemove: () => void;
  textRef: Ref<HTMLDivElement>;
}

/** Settings of the selected annotation. */
export function MarkPanel({ mark, page, onChange, onPlace, onRemove, textRef }: MarkPanelProps) {
  const { t } = useI18n<AnnotateMessages>();
  const { id, kind, source, contents } = mark;
  const replies = source?.replies ?? [];
  const canComment = source?.canComment ?? true;
  return (
    <>
      {canComment ? (
        <div ref={textRef}>
          <TextArea
            label={t(kind === "note" ? "annotate.note" : "annotate.comment")}
            rows={3}
            value={contents}
            onChange={(value) => onChange({ contents: value }, `text-${id}`)}
          />
        </div>
      ) : (
        contents.trim() && <p className="wrap-anywhere whitespace-pre-line">{contents}</p>
      )}
      {source?.author && <p className="text-sm wrap-anywhere text-text-2">{t("annotate.author", { name: source.author })}</p>}
      {replies.length > 0 && (
        <section aria-label={t("annotate.replies")} className="grid gap-2">
          <h3 className="font-semibold">{t("annotate.replies")}</h3>
          <ul className="grid gap-2">
            {replies.map((reply, index) => (
              <li key={index} className="border-l-2 border-border pl-3 wrap-anywhere">
                {reply.author && <p className="text-sm text-text-2">{reply.author}</p>}
                <p className="whitespace-pre-line">{reply.contents}</p>
              </li>
            ))}
          </ul>
          {!source?.isLocked && <p className="text-sm text-text-2">{t("annotate.replies-go", { count: replies.length })}</p>}
        </section>
      )}
      {source?.isLocked ? (
        <p className="text-sm text-text-2">{t("annotate.locked")}</p>
      ) : (
        <div>
          <Button tone="danger" onPress={onRemove}>{t("core.editor.remove")}</Button>
        </div>
      )}
      {kind === "other"
        ? !source?.isLocked && <p className="text-sm text-text-2">{t(canComment ? "annotate.fixed-comment" : "annotate.fixed")}</p>
        : (
          <>
            <StyleFields style={mark} kind={kind} onChange={(patch, field) => onChange(patch, `${field}-${id}`)} />
            <MoreSettings title={t("core.editor.place")}>
              <BoxFields
                box={mark.box}
                page={page}
                minimum={kind === "ink" ? INK_MINIMUM : undefined}
                fields={kind === "note" ? ["x", "y"] : undefined}
                onChange={onPlace}
              />
            </MoreSettings>
          </>
        )}
    </>
  );
}
