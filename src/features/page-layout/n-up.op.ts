import { defineOperation } from "../../platform/operation";
import { nUpOperation } from "./operation";
import { nUpSheets } from "./sheetLayout";
import { layOutSheets } from "./sheets";

export default defineOperation(nUpOperation, (input, context) =>
  layOutSheets(input.file, input.outputName, context, (forms) => nUpSheets(input, forms[0], forms.length)));
