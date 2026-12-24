import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type CreateFormMessages = typeof import("./messages.vi").default;
export const message = messagesOf<CreateFormMessages>();

export const FIELD_LIMITS = { fields: 2000, name: 100, options: 500, side: 6, fontSize: { min: 4, max: 144 }, maxLength: 10_000 } as const;

/** In points from the top left corner of the page as displayed. */
export interface FieldPlace {
  /** Zero-based. */
  readonly pageIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface FieldBase {
  /** Identifies the field in data files. */
  readonly name: string;
  /** Read out by screen readers and shown as a hint. The name when omitted. */
  readonly label?: string;
  readonly isRequired?: boolean;
}

interface TextLook {
  /** In points. Fits the box when omitted. */
  readonly fontSize?: number;
}

export type NewField =
  | (FieldBase & TextLook & { readonly type: "text"; readonly place: FieldPlace; readonly isMultiline?: boolean; readonly maxLength?: number; readonly value?: string })
  | (FieldBase & { readonly type: "checkbox"; readonly place: FieldPlace; readonly value?: boolean })
  /** One button per choice. */
  | (FieldBase & { readonly type: "radio"; readonly choices: ReadonlyArray<{ readonly label: string; readonly place: FieldPlace }>; readonly value?: string })
  | (FieldBase & TextLook & { readonly type: "dropdown"; readonly place: FieldPlace; readonly options: readonly string[]; readonly allowsOther?: boolean; readonly value?: string })
  | (FieldBase & TextLook & { readonly type: "list"; readonly place: FieldPlace; readonly options: readonly string[]; readonly allowsSeveral?: boolean; readonly value?: readonly string[] })
  /** An empty place that other apps can sign digitally. */
  | (FieldBase & { readonly type: "signature"; readonly place: FieldPlace });

export interface CreateFormInput {
  readonly file: InputFile;
  readonly fields: readonly NewField[];
  readonly outputName: string;
}

export const placesOf = (field: NewField): readonly FieldPlace[] => (field.type === "radio" ? field.choices.map(({ place }) => place) : [field.place]);
export const optionsOf = (field: NewField): readonly string[] =>
  field.type === "radio" ? field.choices.map(({ label }) => label) : field.type === "dropdown" || field.type === "list" ? field.options : [];

export const createFormOperation = operationRef<CreateFormInput>("create-form", ({ fields }) => {
  if (fields.length === 0 || fields.length > FIELD_LIMITS.fields) throw invalidInput(message("create-form.error.no-fields"));
  const names = new Set<string>();
  for (const field of fields) {
    const name = field.name.trim().normalize("NFC");
    // eslint-disable-next-line no-control-regex
    if (!name || name.length > FIELD_LIMITS.name || /[.\0-\x1f]/.test(name)) throw invalidInput(message("create-form.error.name", { max: FIELD_LIMITS.name }));
    if (names.has(name)) throw invalidInput(message("create-form.error.duplicate", { name }));
    names.add(name);
    for (const { pageIndex, x, y, width, height } of placesOf(field)) {
      const isValid = Number.isInteger(pageIndex) && pageIndex >= 0 && [x, y, width, height].every(Number.isFinite);
      if (!isValid || width < FIELD_LIMITS.side || height < FIELD_LIMITS.side) throw invalidInput(message("create-form.error.area", { name }));
    }
    if (field.type === "radio" || field.type === "dropdown" || field.type === "list") {
      const options = optionsOf(field).map((option) => option.trim());
      const min = field.type === "radio" ? 2 : 1;
      if (options.length < min || options.length > FIELD_LIMITS.options || options.includes("") || new Set(options).size !== options.length) {
        throw invalidInput(message("create-form.error.options", { name, min }));
      }
    }
    const { fontSize, maxLength } = field as { fontSize?: number; maxLength?: number };
    const { min, max } = FIELD_LIMITS.fontSize;
    const isSizeValid = fontSize === undefined || (fontSize >= min && fontSize <= max);
    const isLengthValid = maxLength === undefined || (Number.isInteger(maxLength) && maxLength > 0 && maxLength <= FIELD_LIMITS.maxLength);
    if (!isSizeValid || !isLengthValid) throw invalidInput(message("create-form.error.settings", { name }));
  }
});

