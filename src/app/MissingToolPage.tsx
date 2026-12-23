import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";

/** A direct link to a tool that needs a server, in a build that has none. */
export function MissingToolPage({ title }: { title: string }) {
  const { t } = useI18n();
  return (
    <TextPage title={title}>
      <p className="mt-1 text-text-2">{t("core.server.missing-tool")}</p>
      <Button href="#/" className="mt-6">
        {t("core.not-found.home")}
      </Button>
    </TextPage>
  );
}
