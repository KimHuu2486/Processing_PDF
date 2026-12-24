import { useAvailableTools } from "../../app/localOnly";
import { sendFilesTo, toolsFor } from "../../app/openFiles";
import { useI18n } from "../../platform/i18n";
import type { ResultFile } from "../../platform/useJob";
import type { MenuItemData } from "../../ui/primitives/Menu";

/** The other tools that take these results, as entries of the "continue" menu. */
export function useNextTools() {
  const { localized } = useI18n();
  const tools = useAvailableTools();
  return (current: string, files: readonly ResultFile[]): MenuItemData[] => {
    const results = files.map(({ name, blob, mimeType }) => new File([blob], name, { type: mimeType }));
    return toolsFor(tools, results)
      .filter(({ id }) => id !== current)
      .map(({ id, title, icon }) => ({
        id,
        label: localized(title),
        icon,
        onAction: () => sendFilesTo(id, results),
      }));
  };
}
