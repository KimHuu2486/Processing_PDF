import { imagesToPdf } from "../../pdf/imagesToPdf";
import { defineOperation } from "../../platform/operation";
import { imagesToPdfOperation } from "./operation";

export default defineOperation(imagesToPdfOperation, imagesToPdf);
