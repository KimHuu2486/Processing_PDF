import { useI18n } from "../../../platform/i18n";
import { NumberField } from "../../../ui/primitives/NumberField";
import { mmToPoints, pointsToMm } from "../units";
import { moveBox, resizeBox, type Box, type Size } from "./boxMath";

export interface BoxFieldsProps {
  box: Box;
  page: Size;
  onChange: (box: Box) => void;
  /** Shortest side, in points. */
  minimum?: number;
  keepsAspect?: boolean;
  isDisabled?: boolean;
  /** For objects whose size follows from something else. */
  fields?: readonly (typeof FIELDS)[number][];
}

const FIELDS = ["x", "y", "width", "height"] as const;

/** Place and size of an object in numbers: the way without dragging. */
export function BoxFields({ box, page, onChange, minimum = 6, keepsAspect = false, isDisabled, fields = FIELDS }: BoxFieldsProps) {
  const { t } = useI18n();
  const options = { minimum, keepsAspect };
  const largest = resizeBox(box, "south-east", page.width, page.height, page, options);
  const smallest = resizeBox(box, "south-east", -page.width, -page.height, page, options);
  const limits = {
    x: [0, page.width - box.width],
    y: [0, page.height - box.height],
    width: [smallest.width, largest.width],
    height: [smallest.height, largest.height],
  };
  const apply = (field: (typeof FIELDS)[number], value: number) => {
    const change = mmToPoints(value) - box[field];
    if (field === "x") return moveBox(box, change, 0, page);
    if (field === "y") return moveBox(box, 0, change, page);
    return resizeBox(box, "south-east", field === "width" ? change : 0, field === "height" ? change : 0, page, options);
  };
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1">
      {fields.map((field) => {
        const [low, high] = limits[field];
        const max = Math.floor(pointsToMm(Math.max(0, high)) * 10) / 10;
        return (
          <NumberField
            key={field}
            label={t(`core.editor.${field}`)}
            value={Math.min(max, pointsToMm(box[field]))}
            min={Math.min(max, Math.ceil(pointsToMm(low) * 10) / 10)}
            max={max}
            isDisabled={isDisabled}
            onChange={(value) => onChange(apply(field, value))}
          />
        );
      })}
    </div>
  );
}
