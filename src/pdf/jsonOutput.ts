import type { JobOutput } from "../platform/job";
import { suffixedFileName } from "./naming";

/** The result of an operation that reads a document: one JSON file. */
export function jsonOutput(sourceName: string, suffix: string, value: unknown): JobOutput {
  const mimeType = "application/json";
  const blob = new Blob([JSON.stringify(value)], { type: mimeType });
  return { files: [{ name: suffixedFileName(sourceName, suffix, ".json"), mimeType, blob }] };
}
