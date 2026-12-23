import { defineOperation } from "../../platform/operation";
import { type NUpInput, nUpOperation } from "./operation";
import { type Cell, layOutSheets } from "./sheets";

type Grid = Pick<NUpInput, "columns" | "rows" | "margin" | "gap">;

function cellSize({ columns, rows, margin, gap }: Grid, width: number, height: number) {
  return {
    width: (width - 2 * margin - (columns - 1) * gap) / columns,
    height: (height - 2 * margin - (rows - 1) * gap) / rows,
  };
}

export default defineOperation(nUpOperation, (input, context) => {
  const { file, columns, rows, size, orientation, margin, gap, order, outputName } = input;
  const perSheet = columns * rows;
  return layOutSheets(file, outputName, context, (forms) => {
    const [short, long] = [size.width, size.height].sort((a, b) => a - b);
    const scaleOn = (width: number, height: number) => {
      const cell = cellSize(input, width, height);
      return Math.min(cell.width / forms[0].width, cell.height / forms[0].height);
    };
    const isLandscape = orientation === "auto" ? scaleOn(long, short) > scaleOn(short, long) : orientation === "landscape";
    const [width, height] = isLandscape ? [long, short] : [short, long];
    const cell = cellSize(input, width, height);
    const cellAt = (position: number): Cell => {
      const [column, row] = order === "rows"
        ? [position % columns, Math.floor(position / columns)]
        : [Math.floor(position / rows), position % rows];
      return {
        ...cell,
        x: margin + column * (cell.width + gap),
        y: height - margin - cell.height - row * (cell.height + gap),
      };
    };
    return Array.from({ length: Math.ceil(forms.length / perSheet) }, (_, sheet) => ({
      width,
      height,
      places: Array.from({ length: perSheet }, (__, position) => {
        const pageIndex = sheet * perSheet + position;
        return { pageIndex: pageIndex < forms.length ? pageIndex : undefined, cell: cellAt(position) };
      }),
    }));
  });
});
