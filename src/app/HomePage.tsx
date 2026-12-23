import { useState } from "react";

import { useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";
import { TOOL_CATEGORIES } from "../platform/tool";
import { HomeScreen } from "../ui/home/HomeScreen";
import { AppPage } from "./AppPage";
import { OpenFilesDialog } from "./OpenFilesDialog";
import { useToolList } from "./preferences";
import { useToolItems } from "./useToolItems";

export function HomePage() {
  const { t } = useI18n();
  const items = useToolItems();
  const hiddenCount = tools.length - items.length;
  const recent = useToolList("recent");
  const [opened, setOpened] = useState<readonly File[]>([]);
  return (
    <AppPage hasSearch={false}>
      <HomeScreen
        title={t("core.home.title")}
        openLabel={t("core.open.button")}
        tools={items}
        categories={TOOL_CATEGORIES.map((id) => ({ id, title: t(`core.category.${id}`) }))}
        recent={recent}
        onOpenFiles={setOpened}
        notice={
          hiddenCount > 0 && (
            <>
              {t("core.privacy.hidden-count", { count: hiddenCount })}{" "}
              <a href="#/privacy" className="inline-flex min-h-11 items-center underline underline-offset-4">
                {t("core.privacy.open")}
              </a>
            </>
          )
        }
      />
      <OpenFilesDialog files={opened} onClose={() => setOpened([])} />
    </AppPage>
  );
}
