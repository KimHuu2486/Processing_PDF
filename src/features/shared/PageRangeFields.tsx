import type { PageRange } from "../../pdf/types";
import { NumberField } from "../../ui/primitives/NumberField";
import type { FieldChecks } from "./useFieldChecks";

export interface PageRangeFieldsProps {
  /** Names of the first and the last page field. */
  labels: { start: string; end: string };
  range: PageRange;
  onChange: (range: PageRange) => void;
  pageCount: number;
  checks: FieldChecks;
  isDisabled?: boolean;
}

/** First and last page. The tool checks that they are in order when the job starts. */
export function PageRangeFields({
  labels,
  range,
  onChange,
  pageCount,
  checks,
  isDisabled,
}: PageRangeFieldsProps) {
  const field = (side: keyof PageRange) => (
    <NumberField
      label={labels[side]}
      value={range[side]}
      min={1}
      max={pageCount}
      allowDecimals={false}
      isDisabled={isDisabled}
      onChange={(page) => onChange({ ...range, [side]: page })}
      onTypedChange={checks.watch(side)}
    />
  );
  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      {field("start")}
      {field("end")}
    </div>
  );
}
