import { validateImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { operationRef } from "../../platform/operation";

export const scanToPdfOperation = operationRef("scan-to-pdf", validateImagesToPdfInput);
