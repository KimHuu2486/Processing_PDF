import { defineOperation } from "../../platform/operation";
import { joinFiles } from "./joinFiles";
import { mergeAlternateOperation, message } from "./operation";

function takeTurns<P>(files: readonly (readonly P[])[]): P[] {
  const longest = Math.max(...files.map((pages) => pages.length));
  return Array.from({ length: longest }, (_, turn) =>
    files.filter((pages) => turn < pages.length).map((pages) => pages[turn])).flat();
}

export default defineOperation(mergeAlternateOperation, ({ sources, outputName }, context) =>
  joinFiles({
    sources,
    outputName,
    arrange: takeTurns,
    describe: (file, files) => message("merge.alternate-progress", { file, files }),
  }, context));
