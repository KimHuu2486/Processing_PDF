import { defineOperation } from "../../platform/operation";
import { joinFiles } from "./joinFiles";
import { mergeOperation, message } from "./operation";

export default defineOperation(mergeOperation, ({ files, outputName }, context) =>
  joinFiles({
    sources: files.map((file) => ({ file })),
    outputName,
    arrange: (lists) => lists.flat(),
    describe: (file, total) => message("merge.progress", { file, files: total }),
  }, context));
