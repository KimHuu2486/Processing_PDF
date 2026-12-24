import { validateImagesToPdfInput } from "../../pdf/imagesToPdfInput";
import { operationRef } from "../../platform/operation";

export const imagesToPdfOperation = operationRef("images-to-pdf", validateImagesToPdfInput);
