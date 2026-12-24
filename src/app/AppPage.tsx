import type { ReactNode } from "react";

import { offline, useOffline } from "../offline/instance";
import { useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";
import { StatusLine } from "../ui/primitives/StatusLine";
import { AppHeader } from "../ui/shell/AppHeader";
import { Footer } from "../ui/shell/Footer";
import { SOURCE_URL } from "./links";
import { useAppMenu } from "./useAppMenu";
import { useHashRoute } from "./useHashRoute";
import { useToolItems } from "./useToolItems";

export interface AppPageProps {
  /** Contains the page's `<main id="main">`. */
  children: ReactNode;
  /** The homepage has its own search field. */
  hasSearch?: boolean;
}

/** Offers a new version, but never beside a tool: applying it reloads the page and drops open files. */
function UpdateNotice() {
  const { t } = useI18n();
  const { hasUpdate } = useOffline();
  const route = useHashRoute();
  if (!hasUpdate || tools.some(({ id }) => route === `/${id}`)) return null;
  return (
    <div className="border-b border-border bg-surface">
      <StatusLine
        text={t("core.update.available")}
        action={{ label: t("core.update.apply"), onAction: offline.applyUpdate }}
        className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8"
      />
    </div>
  );
}

/** Header and footer around a page. Grid and editor screens fill the window instead. */
export function AppPage({ children, hasSearch = true }: AppPageProps) {
  const { t } = useI18n();
  const menu = useAppMenu();
  const items = useToolItems();
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader menu={menu} tools={hasSearch ? items : undefined} />
      <UpdateNotice />
      {children}
      <Footer
        links={[
          { id: "privacy", label: t("core.menu.privacy"), href: "#/privacy" },
          { id: "source", label: t("core.menu.source"), href: SOURCE_URL },
          { id: "licenses", label: t("core.menu.licenses"), href: "./licenses/third-party.txt" },
        ]}
      />
    </div>
  );
}

/** A page of text in the width of a simple tool. */
export function TextPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AppPage>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-192 flex-1 px-4 py-6 outline-none md:px-6 md:py-8"
      >
        <h1 className="text-xl font-semibold text-balance">{title}</h1>
        {children}
      </main>
    </AppPage>
  );
}
