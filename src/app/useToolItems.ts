import { useMemo } from "react";

import { useI18n } from "../platform/i18n";
import type { ToolItem } from "../ui/tools";
import { useAvailableTools } from "./localOnly";
import { useToolList } from "./preferences";

/** The available tools as the homepage and search show them. */
export function useToolItems(): readonly ToolItem[] {
  const { localized } = useI18n();
  const tools = useAvailableTools();
  const pinned = useToolList("pinned");
  return useMemo(
    () =>
      tools.map(({ id, title, description, category, icon, aliases, execution }) => ({
        id,
        title: localized(title),
        description: localized(description),
        category,
        icon,
        aliases: [...aliases.vi, ...aliases.en],
        execution,
        pinned: pinned.includes(id),
      })),
    [localized, pinned, tools],
  );
}
