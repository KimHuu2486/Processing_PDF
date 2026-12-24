import type { RegisteredTool } from "../platform/registry";
import { sortFiles } from "../ui/files/fileRules";
import { goToRoute } from "./useHashRoute";

/** The tools that can take all of these files together. */
export function toolsFor(tools: readonly RegisteredTool[], files: readonly File[]) {
  if (files.length === 0) return [];
  return tools.filter(
    ({ accept, multiple }) => sortFiles(files, { accept, multiple }).rejected.length === 0,
  );
}

/** Files on their way to the next tool. They stay in memory and are never stored. */
let waiting: { toolId: string; files: readonly File[] } | null = null;

export function sendFilesTo(toolId: string, files: readonly File[]) {
  waiting = { toolId, files };
  goToRoute(`/${toolId}`);
}

/** Hands over the files sent to a tool, once. */
export function takeFiles(toolId: string): readonly File[] | null {
  const sent = waiting;
  waiting = null;
  return sent?.toolId === toolId ? sent.files : null;
}

/** Whether files are on their way to a tool that has not taken them yet. */
export const hasWaitingFiles = () => waiting !== null;
