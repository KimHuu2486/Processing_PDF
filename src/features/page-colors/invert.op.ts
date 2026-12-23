import { defineOperation } from "../../platform/operation";
import { blendPages } from "./blendPages";
import { invertOperation } from "./operation";

/** The difference to white is the inverted colour. */
export default defineOperation(invertOperation, (input, context) =>
  blendPages({ mode: "Difference", gray: 1, progress: "page-colors.invert-progress" }, input, context));
