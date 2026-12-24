import type { FieldValue } from "../../pdf/formFields";
import { readingOrder } from "../shared/editor/readingOrder";
import type { ReportedField, ReportedPlace } from "./operation";

/** By field name. Fields that are not listed have the value of the file. */
export type Values = Readonly<Record<string, FieldValue>>;

/** One box of a field on a page. */
export interface Spot {
  readonly id: string;
  readonly field: ReportedField;
  readonly place: ReportedPlace;
}

const isSame = (a: FieldValue, b: FieldValue) => JSON.stringify(a) === JSON.stringify(b);

export const valueOf = (field: ReportedField, values: Values): FieldValue => (Object.hasOwn(values, field.name) ? values[field.name] : field.value);

export const changedValues = (fields: readonly ReportedField[], values: Values): Values =>
  Object.fromEntries(
    fields.filter((field) => field.canFill && !isSame(valueOf(field, values), field.value)).map((field) => [field.name, valueOf(field, values)]),
  );

export const valuesFrom = (fields: readonly ReportedField[]): Values =>
  Object.fromEntries(fields.filter(({ canFill }) => canFill).map(({ name, value }) => [name, value]));

export const countChanges = (fields: readonly ReportedField[], before: Values, after: Values): number =>
  fields.filter((field) => field.canFill && !isSame(valueOf(field, before), valueOf(field, after))).length;

const isEmpty = (value: FieldValue) => value === null || value === false || value === "" || (Array.isArray(value) && value.length === 0);

export const emptyRequired = (fields: readonly ReportedField[], values: Values): ReportedField[] =>
  fields.filter((field) => field.canFill && field.isRequired && isEmpty(valueOf(field, values)));

export function spotsOf(fields: readonly ReportedField[]): Spot[] {
  const spots = fields.filter(({ canFill }) => canFill).flatMap((field) =>
    field.places.map((place, index) => ({ id: `${index}:${field.name}`, field, place, pageIndex: place.pageIndex, box: place })));
  return readingOrder(spots).map(({ id, field, place }) => ({ id, field, place }));
}

export const limitText = (text: string, max: number | undefined): string => (max === undefined ? text : [...text].slice(0, max).join(""));
