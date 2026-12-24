import type { ReactNode } from "react";

import { useOffline } from "../offline/instance";
import { useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";
import { Button } from "../ui/primitives/Button";
import { Switch } from "../ui/primitives/Checkbox";
import { TextPage } from "./AppPage";
import { setLocalOnly, useLocalOnly } from "./localOnly";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 grid gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function PrivacyPage() {
  const { t } = useI18n();
  const localOnly = useLocalOnly();
  const { storage } = useOffline();
  const uploads = tools.some(({ execution }) => execution !== "local");
  return (
    <TextPage title={t("core.privacy.title")}>
      <Section title={t("core.privacy.files.title")}>
        <p>{t(uploads ? "core.privacy.files.some-upload" : "core.privacy.files.all-local")}</p>
        <p>{t("core.privacy.files.closing")}</p>
      </Section>
      <Section title={t("core.privacy.mode.title")}>
        <Switch
          label={t("core.privacy.mode.label")}
          help={t("core.privacy.mode.help")}
          isSelected={localOnly === "on"}
          onChange={setLocalOnly}
        />
        {localOnly === "leaving" && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="status">{t("core.privacy.mode.reload")}</p>
            <Button onPress={() => window.location.reload()}>
              {t("core.privacy.mode.reload-action")}
            </Button>
          </div>
        )}
      </Section>
      <Section title={t("core.privacy.offline.title")}>
        <p>{t(`core.privacy.offline.${storage}`)}</p>
        <p>{t("core.privacy.offline.text")}</p>
      </Section>
      <Section title={t("core.privacy.stored.title")}>
        <p>{t("core.privacy.stored.text")}</p>
      </Section>
      <Section title={t("core.privacy.tracking.title")}>
        <p>{t("core.privacy.tracking.text")}</p>
      </Section>
    </TextPage>
  );
}
