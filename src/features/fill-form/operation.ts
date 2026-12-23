import { type FormDataFormat } from "../../pdf/formData";
import type { FieldKind, FieldOption, FieldValue } from "../../pdf/formFields";
import { invalidInput } from "../../pdf/validation";
import type { InputFile } from "../../platform/job";
import { messagesOf } from "../../platform/messages";
import { operationRef } from "../../platform/operation";

export type FillFormMessages = typeof import("./messages.vi").default;
export const message = messagesOf<FillFormMessages>();

/** Names for a message, without filling the screen. */
export function listNames(names: readonly string[]): string {
  const shown = names.slice(0, 5).map((name) => (name.length > 60 ? `${name.slice(0, 59)}…` : name));
  return shown.join(", ") + (names.length > shown.length ? `, … (+${names.length - shown.length})` : "");
}

export interface ReadFormInput {
  readonly file: InputFile;
}

/** Where a page shows a field, in points from the top left corner of the page as displayed. */
export interface ReportedPlace {
  readonly pageIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** The option that this box stands for, if the field has several boxes to choose from. */
  readonly option?: string;
}

export interface ReportedField {
  readonly name: string;
  /** The hint that the form shows, if any. */
  readonly label?: string;
  readonly kind: FieldKind;
  readonly value: FieldValue;
  readonly options: readonly FieldOption[];
  /** False for buttons, signatures, passwords, file pickers and read-only fields. */
  readonly canFill: boolean;
  readonly isRequired: boolean;
  readonly isMultiline: boolean;
  readonly allowsSeveral: boolean;
  /** A dropdown list that also takes other text. */
  readonly allowsOther: boolean;
  readonly maxLength?: number;
  readonly isCalculated: boolean;
  /** Zero-based pages that show it. */
  readonly pages: readonly number[];
  /** Without hidden ones. */
  readonly places: readonly ReportedPlace[];
}

/** Content of the JSON file that `read-form` returns. */
export interface FormReport {
  /** "unsupported": the form exists only as XFA. */
  readonly status: "form" | "none" | "unsupported";
  readonly hasXfa: boolean;
  readonly isSigned: boolean;
  readonly fields: readonly ReportedField[];
}

export const readFormOperation = operationRef<ReadFormInput>("read-form", () => {});

export interface FillFormInput {
  readonly file: InputFile;
  /** By full name. Fields that are not listed keep their value. */
  readonly values: Readonly<Record<string, FieldValue>>;
  readonly outputName: string;
}

export const fillFormOperation = operationRef<FillFormInput>("fill-form", ({ values }) => {
  if (Object.keys(values).length === 0) throw invalidInput(message("fill-form.error.no-values"));
});

export interface ResetFormInput {
  readonly file: InputFile;
  /** All fields when omitted. */
  readonly names?: readonly string[];
  readonly outputName: string;
}

export const resetFormOperation = operationRef<ResetFormInput>("reset-form", () => {});

export interface ExportFormInput {
  readonly file: InputFile;
  readonly format: FormDataFormat;
}

export const exportFormOperation = operationRef<ExportFormInput>("export-form", ({ format }) => {
  if (!["json", "xfdf", "csv"].includes(format)) throw invalidInput(message("fill-form.error.format"));
});

export interface ImportFormInput {
  readonly file: InputFile;
  /** JSON, XFDF or CSV, told apart by its content. */
  readonly data: InputFile;
  readonly outputName: string;
}

export const importFormOperation = operationRef<ImportFormInput>("import-form", () => {});
