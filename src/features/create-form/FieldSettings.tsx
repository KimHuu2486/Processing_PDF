import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { NumberField } from "../../ui/primitives/NumberField";
import { MoreSettings } from "../../ui/primitives/SettingsPanel";
import { TextArea } from "../../ui/primitives/TextArea";
import { TextField } from "../../ui/primitives/TextField";
import { BoxFields } from "../shared/editor/BoxFields";
import type { Size } from "../shared/editor/boxMath";
import type { FieldObject } from "./fields";
import { type CreateFormMessages, FIELD_LIMITS } from "./operation";

/** What all objects of one field share. */
export type FieldPatch = Partial<Omit<FieldObject, "id" | "box" | "choice" | "pageIndex" | "field" | "kind">>;

export interface FieldSettingsProps {
  object: FieldObject;
  page: Size;
  isNameTaken: boolean;
  onChange: (patch: FieldPatch, group?: string) => void;
  onChangeOne: (patch: Partial<Pick<FieldObject, "box" | "choice">>, group: string) => void;
  onAddChoice: () => void;
  onRemove: () => void;
}

export function FieldSettings({ object, page, isNameTaken, onChange, onChangeOne, onAddChoice, onRemove }: FieldSettingsProps) {
  const { t } = useI18n<CreateFormMessages>();
  const { id, kind } = object;
  return (
    <>
      <TextField
        label={t("create-form.name")}
        help={t("create-form.name-help")}
        value={object.name}
        error={isNameTaken ? t("create-form.error.duplicate", { name: object.name }) : undefined}
        onChange={(name) => onChange({ name }, `name-${object.field}`)}
      />
      {kind === "radio" && (
        <TextField label={t("create-form.choice")} value={object.choice} onChange={(choice) => onChangeOne({ choice }, `choice-${id}`)} />
      )}
      {(kind === "dropdown" || kind === "list") && (
        <TextArea
          label={t("create-form.options")}
          help={t("create-form.options-help")}
          rows={4}
          value={object.options}
          onChange={(options) => onChange({ options }, `options-${id}`)}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {kind === "radio" && <Button onPress={onAddChoice}>{t("create-form.add-choice")}</Button>}
        <Button tone="danger" onPress={onRemove}>
          {t("core.editor.remove")}
        </Button>
      </div>
      {kind === "signature" ? (
        <p className="text-sm text-text-2">{t("create-form.signature-note")}</p>
      ) : (
        <div>
          <Checkbox label={t("create-form.required")} isSelected={object.isRequired} onChange={(isRequired) => onChange({ isRequired })} />
          {kind === "text" && (
            <Checkbox label={t("create-form.multiline")} isSelected={object.isMultiline} onChange={(isMultiline) => onChange({ isMultiline })} />
          )}
          {kind === "dropdown" && (
            <Checkbox label={t("create-form.allows-other")} isSelected={object.allowsOther} onChange={(allowsOther) => onChange({ allowsOther })} />
          )}
          {kind === "list" && (
            <Checkbox label={t("create-form.allows-several")} isSelected={object.allowsSeveral} onChange={(allowsSeveral) => onChange({ allowsSeveral })} />
          )}
        </div>
      )}
      <MoreSettings title={t("create-form.more")}>
        <TextField
          label={t("create-form.label")}
          help={t("create-form.label-help")}
          value={object.label}
          onChange={(label) => onChange({ label }, `label-${object.field}`)}
        />
        {kind === "text" && (
          <>
            <TextField label={t("create-form.value")} value={object.value} onChange={(value) => onChange({ value }, `value-${id}`)} />
            <NumberField
              key={`length-${id}`}
              label={t("create-form.max-length")}
              help={t("create-form.max-length-help")}
              value={object.maxLength}
              min={0}
              max={FIELD_LIMITS.maxLength}
              allowDecimals={false}
              onChange={(maxLength) => onChange({ maxLength }, `length-${id}`)}
            />
          </>
        )}
      </MoreSettings>
      <MoreSettings title={t("core.editor.place")}>
        <BoxFields
          key={id}
          box={object.box}
          page={page}
          minimum={FIELD_LIMITS.side}
          onChange={(box) => onChangeOne({ box }, `fields-${id}`)}
        />
      </MoreSettings>
    </>
  );
}
