import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";

/** A direct link to a tool that Local-only mode hides. */
export function HiddenToolPage({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <TextPage title={title}>
      <p className="mt-1 text-text-2">{t("core.privacy.hidden-tool")}</p>
      <Button href="#/privacy" className="mt-6">
        {t("core.privacy.open")}
      </Button>
    </TextPage>
  );
}
