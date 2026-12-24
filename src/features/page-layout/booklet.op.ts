import { defineOperation } from "../../platform/operation";
import { bookletOperation } from "./operation";
import { bookletSheets } from "./sheetLayout";
import { layOutSheets } from "./sheets";

export default defineOperation(bookletOperation, (input, context) =>
  layOutSheets(input.file, input.outputName, context, (forms) => bookletSheets(input, forms.length)));
