import { useState } from "react";

import { useI18n } from "../platform/i18n";
import { TOOL_CATEGORIES } from "../platform/tool";
import { HomeScreen } from "../ui/home/HomeScreen";
import { AppPage } from "./AppPage";
import { OpenFilesDialog } from "./OpenFilesDialog";
import { useToolList } from "./preferences";
import { useToolItems } from "./useToolItems";

export function HomePage() {
  const { t } = useI18n();
  const items = useToolItems();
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
      />
      <OpenFilesDialog files={opened} onClose={() => setOpened([])} />
    </AppPage>
  );
}
