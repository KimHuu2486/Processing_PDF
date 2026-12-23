import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <TextPage title={t("core.not-found.title")}>
      <p className="mt-1 text-text-2">{t("core.not-found.text")}</p>
      <Button variant="primary" href="#/" className="mt-6">
        {t("core.not-found.home")}
      </Button>
    </TextPage>
  );
}
