import { defineOperation } from "../../platform/operation";
import { blendPages } from "./blendPages";
import { grayscaleOperation } from "./operation";

/** Takes the hue of the overlay, which has none, and the brightness of the page. */
export default defineOperation(grayscaleOperation, (input, context) =>
  blendPages({ mode: "Color", gray: 0.5, progress: "page-colors.grayscale-progress" }, input, context));
