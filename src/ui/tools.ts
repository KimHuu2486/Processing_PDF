import type { IconComponent } from "./primitives/Icon";

export interface ToolItem {
  /** The route slug, for example `merge`. */
  id: string;
  title: string;
  description: string;
  /** A ToolCategory id. */
  category: string;
  icon: IconComponent;
  /** Search words in both languages. */
  aliases: readonly string[];
  execution: "local" | "server" | "hybrid";
  pinned: boolean;
}

export interface ToolCategory {
  id: string;
  title: string;
}

export const toolHref = (id: string) => `#/${id}`;
