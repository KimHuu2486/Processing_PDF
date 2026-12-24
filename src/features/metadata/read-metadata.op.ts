import { loadPdf } from "../../pdf/document";
import { jsonOutput } from "../../pdf/jsonOutput";
import { readDetails } from "../../pdf/metadata";
import { defineOperation } from "../../platform/operation";
import { readMetadataOperation } from "./operation";

export default defineOperation(readMetadataOperation, async ({ file }) =>
  jsonOutput(file.name, "_metadata", readDetails(await loadPdf(file), file.blob.size)));
