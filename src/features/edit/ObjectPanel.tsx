import type { ReactNode, Ref } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { ColorField } from "../../ui/primitives/ColorField";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { TextArea } from "../../ui/primitives/TextArea";
import { TextField } from "../../ui/primitives/TextField";
import { BoxFields } from "../shared/editor/BoxFields";
import type { Box, Size } from "../shared/editor/boxMath";
import { isLevel, LINE_MINIMUM, type LinkObject, type Placed, targetOf, turn } from "./objects";
import type { EditMessages } from "./operation";

type Patch<T> = T extends unknown ? Partial<Omit<T, "id" | "kind">> : never;

export interface ObjectPanelProps {
  object: Placed;
  page: Size;
  pageCount: number;
  onChange: (patch: Patch<Placed>, group?: string) => void;
  /** Texts follow from their box in their own way. */
  onPlace: (box: Box) => void;
  onRemove: () => void;
  /** Left out when there is no other page to put it on. */
  onAddToAll?: () => void;
  textRef: Ref<HTMLDivElement>;
}

/** Leads to the tool that really removes content. */
function RedactNote({ children }: { children: ReactNode }) {
  const { t } = useI18n<EditMessages>();
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm text-text-2">{children}</p>
      <Button href="#/redact">{t("edit.open-redact")}</Button>
    </div>
  );
}

function LinkFields({ object, pageCount, onChange }: { object: LinkObject } & Pick<ObjectPanelProps, "pageCount" | "onChange">) {
  const { t } = useI18n<EditMessages>();
  const { id, opens, address } = object;
  const isWrong = address.trim() !== "" && targetOf(object) === null;
  return (
    <>
      {opens === null && <p className="text-sm text-text-2">{t("edit.link.other")}</p>}
      <Select
        label={t("edit.link.kind")}
        value={opens}
        onChange={(kind) => onChange({ opens: kind, address: "" })}
        options={(["web", "mail", "page"] as const).map((kind) => ({ id: kind, label: t(`edit.link.kind.${kind}`) }))}
      />
      {opens === "page" && (
        <NumberField
          label={t("edit.link.page")}
          value={object.page}
          min={1}
          max={pageCount}
          onChange={(page) => onChange({ page: Math.round(page) }, `target-${id}`)}
        />
      )}
      {(opens === "web" || opens === "mail") && (
        <TextField
          key={opens}
          label={t(`edit.link.${opens}`)}
          type={opens === "web" ? "url" : "email"}
          value={address}
          onChange={(value) => onChange({ address: value }, `target-${id}`)}
          error={isWrong ? t(`edit.link.${opens}-error`) : undefined}
        />
      )}
    </>
  );
}

/** Settings of the selected object. */
export function ObjectPanel({ object, page, pageCount, onChange, onPlace, onRemove, onAddToAll, textRef }: ObjectPanelProps) {
  const { t } = useI18n<EditMessages>();
  const { id } = object;
  const color = "color" in object && (
    <ColorField label={t("edit.color")} value={object.color} onChange={(value) => onChange({ color: value }, `color-${id}`)} />
  );
  const stroke = "opacity" in object && (
    <NumberField
      label={t("edit.opacity")}
      value={Math.round(object.opacity * 100)}
      min={5}
      max={100}
      onChange={(value) => onChange({ opacity: value / 100 }, `opacity-${id}`)}
    />
  );
  const thickness = "thickness" in object && (
    <NumberField
      label={t("edit.thickness")}
      value={object.thickness}
      min={0.25}
      max={50}
      onChange={(value) => onChange({ thickness: value }, `thickness-${id}`)}
    />
  );

  return (
    <>
      {object.kind === "text" && (
        <div ref={textRef}>
          <TextArea
            label={t("edit.text")}
            rows={3}
            value={object.text}
            onChange={(text) => onChange({ text }, `text-${id}`)}
          />
        </div>
      )}
      {object.kind === "link" && <LinkFields object={object} pageCount={pageCount} onChange={onChange} />}
      <div className="flex flex-wrap gap-2">
        <Button tone="danger" onPress={onRemove}>{t("core.editor.remove")}</Button>
        {onAddToAll && <Button onPress={onAddToAll}>{t("core.editor.add-to-all")}</Button>}
      </div>
      {object.kind === "text" && (
        <>
          <NumberField
            label={t("edit.font-size")}
            value={Math.round(object.size * 10) / 10}
            min={4}
            max={144}
            onChange={(size) => onChange({ size }, `size-${id}`)}
          />
          {color}
          <Segmented
            label={t("edit.align")}
            value={object.align}
            onChange={(align) => onChange({ align })}
            options={(["left", "center", "right"] as const).map((align) => ({ id: align, label: t(`edit.align.${align}`) }))}
          />
          {object.cover && (
            <>
              <ColorField
                label={t("edit.cover-color")}
                value={object.cover.color}
                onChange={(value) => onChange({ cover: { ...object.cover!, color: value } }, `cover-${id}`)}
              />
              <RedactNote>{t("edit.old-text-stays")}</RedactNote>
            </>
          )}
        </>
      )}
      {object.kind === "cover" && (
        <>
          {color}
          <RedactNote>{t("edit.cover-stays")}</RedactNote>
        </>
      )}
      {(object.kind === "line" || object.kind === "arrow") && (
        <>
          {color}
          {thickness}
          {stroke}
          {(object.kind === "arrow" || !isLevel(object)) && (
            <div className="flex flex-wrap gap-2">
              {object.kind === "arrow" && (
                <Button onPress={() => onChange({ start: turn(object.start, false) })}>{t("edit.turn-around")}</Button>
              )}
              {!isLevel(object) && (
                <Button onPress={() => onChange({ start: turn(object.start, true) })}>{t("edit.mirror")}</Button>
              )}
            </div>
          )}
        </>
      )}
      {(object.kind === "rectangle" || object.kind === "ellipse") && (
        <>
          {/* One of the two always stays, or nothing would be left to see. */}
          <Checkbox
            label={t("edit.has-line")}
            isSelected={object.line !== null}
            onChange={(isOn) => onChange({ line: isOn ? "#c81e1e" : null, ...(isOn || object.fill ? {} : { fill: "#ffe08a" }) })}
          />
          {object.line !== null && (
            <>
              <ColorField label={t("edit.line-color")} value={object.line} onChange={(line) => onChange({ line }, `line-${id}`)} />
              {thickness}
            </>
          )}
          <Checkbox
            label={t("edit.has-fill")}
            isSelected={object.fill !== null}
            onChange={(isOn) => onChange({ fill: isOn ? "#ffe08a" : null, ...(isOn || object.line ? {} : { line: "#c81e1e" }) })}
          />
          {object.fill !== null && (
            <ColorField label={t("edit.fill-color")} value={object.fill} onChange={(fill) => onChange({ fill }, `fill-${id}`)} />
          )}
          {stroke}
        </>
      )}
      <MoreSettings title={t("core.editor.place")}>
        <BoxFields
          box={object.box}
          page={page}
          minimum={object.kind === "line" || object.kind === "arrow" ? LINE_MINIMUM : undefined}
          keepsAspect={object.kind === "image"}
          fields={object.kind === "text" ? ["x", "y", "width"] : undefined}
          onChange={onPlace}
        />
      </MoreSettings>
    </>
  );
}
