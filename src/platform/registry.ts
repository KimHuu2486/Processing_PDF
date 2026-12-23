import { lazy, type ComponentType } from "react";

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
async function loadScreen(tool: ToolManifest) {
  const catalog = (locale: Locale) => catalogs[`../features/${tool.id}/messages.${locale}.ts`]();
  const [screen, vi, en] = await Promise.all([tool.load(), catalog("vi"), catalog("en")]);
  registerMessages({ vi, en });
  return screen;
}

const position = (tool: ToolManifest) =>
  TOOL_CATEGORIES.indexOf(tool.category) * 1000 + tool.capabilities[0];

/** Every tool, by category and then by its first capability ID. */
export const tools: readonly RegisteredTool[] = Object.values(manifests)
  .sort((a, b) => position(a) - position(b))
  .map((tool) => ({ ...tool, Component: lazy(() => loadScreen(tool)) }));
