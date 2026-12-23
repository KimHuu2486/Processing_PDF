import type { ReactNode } from "react";

import { useI18n } from "../platform/i18n";
import { AppHeader } from "../ui/shell/AppHeader";
import { Footer } from "../ui/shell/Footer";
import { useAppMenu } from "./useAppMenu";
import { useToolItems } from "./useToolItems";

const SOURCE_URL = "https://github.com/KimHuu2486/Processing_PDF";

export interface AppPageProps {
  /** Contains the page's `<main id="main">`. */
  children: ReactNode;
  /** The homepage has its own search field. */
  hasSearch?: boolean;
}

/** Header and footer around a page. Grid and editor screens fill the window instead. */
export function AppPage({ children, hasSearch = true }: AppPageProps) {
  const { t } = useI18n();
  const menu = useAppMenu();
  const items = useToolItems();
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader menu={menu} tools={hasSearch ? items : undefined} />
      {children}
      <Footer
        links={[
          { id: "privacy", label: t("core.menu.privacy"), href: "#/privacy" },
          { id: "source", label: t("core.menu.source"), href: SOURCE_URL },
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
