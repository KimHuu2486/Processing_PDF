import { imagesToPdf } from "../../pdf/imagesToPdf";
import { defineOperation } from "../../platform/operation";
import { scanToPdfOperation } from "./operation";

export default defineOperation(scanToPdfOperation, imagesToPdf);
