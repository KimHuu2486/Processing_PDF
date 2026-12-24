import { Check } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";

import { cn } from "../../lib/cn";
import type { FieldValue } from "../../pdf/formFields";
import { useI18n } from "../../platform/i18n";
import type { Size } from "../shared/editor/boxMath";
import type { FillFormMessages, ReportedField } from "./operation";
import { useFieldLabel } from "./useFieldLabel";
import { limitText, type Spot, valueOf, type Values } from "./values";

export interface PageFieldsProps {
  page: Size;
  /** The boxes on this page, in reading order. */
  spots: readonly Spot[];
  values: Values;
  onChange: (field: ReportedField, value: FieldValue) => void;
  isDisabled: boolean;
  /** On narrow screens the boxes are buttons that open a large control. */
  opensControls: boolean;
  activeId: string | null;
  onOpen: (spot: Spot) => void;
  /** Tab past the last box, or back past the first. True if another page takes the focus. */
  onLeave: (step: 1 | -1) => boolean;
  /** Which box to focus when the page has changed. */
  entry: "first" | "last" | null;
}

/** Longest usual size of text in a form, in points. */
const TEXT_SIZE = 12;

// Pages are white in every theme, so the colours are fixed.
const look =
  "absolute m-0 block rounded-none border-0 bg-[#e6eefb] p-0 px-[0.2em] text-[#111] inset-ring inset-ring-[#76839a] outline-offset-0 hover:bg-[#d6e4fa] focus-visible:z-1 focus-visible:outline-2 focus-visible:outline-[#1f5fbf] disabled:opacity-100";

const isTicked = ({ place }: Spot, value: FieldValue) => (place.option === undefined ? value === true : value === place.option);

/** The fields of a form on top of the picture of their page. */
export function PageFields({ page, spots, values, onChange, isDisabled, opensControls, activeId, onOpen, onLeave, entry }: PageFieldsProps) {
  const { t } = useI18n<FillFormMessages>();
  const labelOf = useFieldLabel();
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!entry) return;
    const controls = layer.current?.querySelectorAll<HTMLElement>("[data-field]");
    controls?.[entry === "first" ? 0 : controls.length - 1]?.focus();
  }, [entry]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    const controls = [...(layer.current?.querySelectorAll<HTMLElement>("[data-field]") ?? [])];
    const edge = controls[event.shiftKey ? 0 : controls.length - 1];
    // Only one radio button of a group takes the Tab key.
    const isAtEdge = (item: Element | EventTarget) =>
      item === edge || (item instanceof HTMLInputElement && item.type === "radio" && edge instanceof HTMLInputElement && item.name === edge.name);
    if (isAtEdge(event.target) && onLeave(event.shiftKey ? -1 : 1)) event.preventDefault();
  };

  const styleOf = ({ field: { isMultiline, kind }, place }: Spot): CSSProperties => {
    const size = Math.min(TEXT_SIZE, place.height * (isMultiline || kind === "list" ? 1 : 0.68));
    return {
      left: `${(place.x / page.width) * 100}%`,
      top: `${(place.y / page.height) * 100}%`,
      width: `${(place.width / page.width) * 100}%`,
      height: `${(place.height / page.height) * 100}%`,
      fontSize: `${(size / page.width) * 100}cqw`,
      lineHeight: isMultiline ? 1.25 : undefined,
    };
  };

  const shownText = ({ options }: ReportedField, value: FieldValue) => {
    const nameOf = (item: string) => options.find((option) => option.value === item)?.label ?? item;
    if (Array.isArray(value)) return value.map(nameOf).join(", ");
    return typeof value === "string" ? nameOf(value) : "";
  };

  const control = (spot: Spot) => {
    const { id, field, place } = spot;
    const { kind, options } = field;
    const value = valueOf(field, values);
    const isBox = kind === "checkbox" || kind === "radio";
    const tick = <Check aria-hidden strokeWidth={3} className="pointer-events-none size-full" />;
    const shared = { "data-field": id, "aria-label": labelOf(spot), "aria-required": field.isRequired || undefined, disabled: isDisabled };

    if (opensControls) {
      return (
        <button
          key={id}
          {...shared}
          type="button"
          aria-required={undefined}
          aria-label={t("fill-form.open", { name: labelOf(spot) })}
          aria-pressed={isBox ? isTicked(spot, value) : undefined}
          onClick={() => {
            if (isBox) onChange(field, place.option === undefined ? value !== true : place.option);
            onOpen(spot);
          }}
          className={cn(
            look, "cursor-pointer overflow-hidden text-left whitespace-pre-wrap",
            // A finger needs more room than most boxes have.
            "after:absolute after:-inset-1.5",
            kind === "radio" && "rounded-full", isBox && "px-0", id === activeId && "z-1 outline-2 outline-[#1f5fbf]",
          )}
          style={styleOf(spot)}
        >
          {isBox ? isTicked(spot, value) && tick : shownText(field, value)}
        </button>
      );
    }
    if (isBox) {
      return (
        <label key={id} className={cn(look, "cursor-pointer px-0 has-focus-visible:z-1 has-focus-visible:outline-2 has-focus-visible:outline-[#1f5fbf]", kind === "radio" && "rounded-full")} style={styleOf(spot)}>
          <input
            {...shared}
            type={kind === "radio" ? "radio" : "checkbox"}
            name={field.name}
            checked={isTicked(spot, value)}
            onChange={(event) => onChange(field, place.option === undefined ? event.target.checked : event.target.checked ? place.option : null)}
            className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
          />
          <span className="pointer-events-none block size-full opacity-0 peer-checked:opacity-100">{tick}</span>
        </label>
      );
    }
    if (kind === "list" || (kind === "dropdown" && !field.allowsOther)) {
      const isMultiple = kind === "list";
      return (
        <select
          key={id}
          {...shared}
          multiple={isMultiple}
          value={isMultiple ? [...((value as readonly string[] | null) ?? [])] : (value as string)}
          onChange={(event) => {
            const chosen = [...event.target.selectedOptions].map((option) => option.value);
            onChange(field, isMultiple ? (field.allowsSeveral ? chosen : chosen.slice(-1)) : chosen[0]);
          }}
          className={cn(look, "appearance-auto")}
          style={styleOf(spot)}
        >
          {!isMultiple && <option value="" />}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }
    const text = {
      ...shared, value: value as string, spellCheck: false, autoComplete: "off", style: styleOf(spot),
      onChange: (event: { target: { value: string } }) => onChange(field, limitText(event.target.value, field.maxLength)),
    };
    if (field.isMultiline) return <textarea key={id} {...text} className={cn(look, "resize-none")} />;
    const listId = `options-${id}`;
    return (
      <span key={id} className="contents">
        <input {...text} type="text" list={options.length > 0 ? listId : undefined} className={look} />
        {options.length > 0 && (
          <datalist id={listId}>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </datalist>
        )}
      </span>
    );
  };

  return (
    <div ref={layer} data-page-fields className="@container absolute inset-0" onKeyDown={onKeyDown}>
      {spots.map(control)}
    </div>
  );
}
