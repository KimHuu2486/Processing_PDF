import type { ComponentType } from "react";

import type { Locale, Localized } from "./messages";

export const TOOL_CATEGORIES = [
  "organize",
  "optimize",
  "to-pdf",
  "from-pdf",
  "edit",
  "security",
  "forms",
  "utilities",
] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

/** Default export of `features/<id>/tool.ts`. Must stay free of PDF engines. */
export interface ToolManifest {
  /** Folder name and route: `#/merge`. Never changes once released. */
  readonly id: string;
  /**
   * Capability IDs this tool owns in docs/DESIGN_SYSTEM.md. Ownership only:
   * docs/FEATURE_MATRIX.md records which of them are finished.
   */
  readonly capabilities: readonly [number, ...number[]];
  readonly category: ToolCategory;
  /** Where files are processed. Local-only Mode removes "server" tools. */
  readonly execution: "local" | "server" | "hybrid";
  readonly title: Localized;
  /** For narrow places such as the header; the title is the default. */
  readonly shortTitle?: Localized;
  readonly description: Localized;
  /** Extra search words. */
  readonly aliases: Readonly<Record<Locale, readonly string[]>>;
  readonly icon: ComponentType<{ className?: string }>;
  /** MIME types and extensions for the file picker. */
  readonly accept: readonly string[];
  /** Takes several files at once. */
  readonly multiple?: boolean;
  load(): Promise<{ default: ComponentType }>;
}
