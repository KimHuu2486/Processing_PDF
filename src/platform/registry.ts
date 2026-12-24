import { lazy, type ComponentType } from "react";

import { apiOrigin } from "./backend";
import { registerMessages } from "./i18n";
import type { Catalog, Locale } from "./messages";
import { TOOL_CATEGORIES, type ToolManifest } from "./tool";

export interface RegisteredTool extends ToolManifest {
  /** The tool's screen. Loads its code and its messages on first render. */
  readonly Component: ComponentType;
}

const manifests = import.meta.glob<ToolManifest>("../features/*/tool.ts", {
  eager: true,
  import: "default",
});
const catalogs = import.meta.glob<Catalog>("../features/*/messages.*.ts", { import: "default" });

/** Both languages load together, so switching also works offline. */
export async function loadMessages(toolId: string): Promise<void> {
  const catalog = (locale: Locale) => catalogs[`../features/${toolId}/messages.${locale}.ts`]();
  const [vi, en] = await Promise.all([catalog("vi"), catalog("en")]);
  registerMessages({ vi, en });
}

async function loadScreen(tool: ToolManifest) {
  const [screen] = await Promise.all([tool.load(), loadMessages(tool.id)]);
  return screen;
}

const position = (tool: ToolManifest) =>
  TOOL_CATEGORIES.indexOf(tool.category) * 1000 + tool.capabilities[0];

/** Every manifest, by category and then by its first capability ID. */
export const allTools: readonly RegisteredTool[] = Object.values(manifests)
  .sort((a, b) => position(a) - position(b))
  .map((tool) => ({ ...tool, Component: lazy(() => loadScreen(tool)) }));

/** What a build can offer. Without a server, hybrid tools always run in the browser. */
export function offeredTools(
  tools: readonly RegisteredTool[],
  hasServer: boolean,
): readonly RegisteredTool[] {
  if (hasServer) return tools;
  return tools
    .filter(({ execution }) => execution !== "server")
    .map((tool) => (tool.execution === "hybrid" ? { ...tool, execution: "local" } : tool));
}

/** The tools of this build. */
export const tools = offeredTools(allTools, apiOrigin !== undefined);

/** Tools that this build leaves out because it has no server. Old links to them still explain themselves. */
export const missingTools = allTools.filter(({ id }) => !tools.some((tool) => tool.id === id));
