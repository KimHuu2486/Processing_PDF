import { FolderOpen } from "lucide-react";

import { SOURCE_URL } from "../../app/links";
import { togglePinned, useToolList } from "../../app/preferences";
import { useAppMenu } from "../../app/useAppMenu";
import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import type { MenuSectionData } from "../../ui/primitives/Menu";

/** Name and pin of a tool, for the ToolHeader of every layout. */
export function useToolHeader({ id, title }: Pick<ToolManifest, "id" | "title">) {
  const { localized } = useI18n();
  const isPinned = useToolList("pinned").includes(id);
  return {
    title: localized(title),
    pin: { isPinned, onChange: (pinned: boolean) => togglePinned(id, pinned) },
  };
}

/** The menu of grid and editor screens, which have no app header or footer. */
export function useFullScreenMenu(
  sections: readonly MenuSectionData[],
  onOpenAnother: () => void,
): MenuSectionData[] {
  const { t } = useI18n();
  const app = useAppMenu();
  return [
    ...sections,
    {
      id: "file",
      items: [
        { id: "open", label: t("core.tool.open-another"), icon: FolderOpen, onAction: onOpenAnother },
      ],
    },
    ...app,
    {
      id: "about",
      title: t("core.ui.byline"),
      items: [{ id: "source", label: t("core.menu.source"), href: SOURCE_URL }],
    },
  ];
}
