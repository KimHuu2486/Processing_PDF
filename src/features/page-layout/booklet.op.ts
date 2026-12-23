import { defineOperation } from "../../platform/operation";
import { bookletOperation } from "./operation";
import { layOutSheets, type Sheet } from "./sheets";

export default defineOperation(bookletOperation, ({ file, size, margin, binding, outputName }, context) =>
  layOutSheets(file, outputName, context, (forms) => {
    const [height, width] = [size.width, size.height].sort((a, b) => a - b);
    const cell = { y: margin, width: width / 2 - 2 * margin, height: height - 2 * margin };
    // Each folded sheet holds four pages; missing ones are blank at the end.
    const count = Math.ceil(forms.length / 4) * 4;
    const side = (left: number, right: number): Sheet => {
      const [first, second] = binding === "left" ? [left, right] : [right, left];
      const place = (page: number, x: number) => ({
        pageIndex: page < forms.length ? page : undefined,
        cell: { ...cell, x },
      });
      return { width, height, places: [place(first, margin), place(second, width / 2 + margin)] };
    };
    return Array.from({ length: count / 4 }, (_, sheet) => [
      side(count - 1 - 2 * sheet, 2 * sheet),
      side(2 * sheet + 1, count - 2 - 2 * sheet),
    ]).flat();
  }));
