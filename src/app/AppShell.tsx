import { FileText, Menu, ShieldCheck } from "lucide-react";
import { type ReactNode } from "react";

import { Button, PrivacyDialog } from "../components";
import { cn } from "../lib/cn";
import { setLocale, useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";

interface AppShellProps {
  currentPath: string;
  children: ReactNode;
}

function NavLink({
  currentPath,
  path,
  children,
  className,
}: {
  currentPath: string;
  path: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={`#${path}`}
      aria-current={currentPath === path ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
        currentPath === path && "bg-brand-50 text-brand-800",
        className,
      )}
    >
      {children}
    </a>
  );
}

function LanguageSwitch() {
  const { t, locale } = useI18n();
  const next = locale === "vi" ? "en" : "vi";
  return (
    <Button
      variant="ghost"
      lang={next}
      aria-label={t("core.app.switch-language")}
      onPress={() => setLocale(next)}
    >
      {next.toUpperCase()}
    </Button>
  );
}

function AppHeader({ currentPath }: { currentPath: string }) {
  const { t, localized } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#/"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg pr-2 font-bold text-slate-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          aria-label={t("core.app.home-link")}
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <FileText className="size-5" aria-hidden="true" />
          </span>
          <span>PDF Tools</span>
        </a>

        <nav
          aria-label={t("core.app.main-nav")}
          className="hidden min-w-0 flex-1 items-center gap-1 lg:flex"
        >
          {tools.slice(0, 4).map((tool) => (
            <NavLink key={tool.id} path={`/${tool.id}`} currentPath={currentPath}>
              {localized(tool.shortTitle ?? tool.title)}
            </NavLink>
          ))}
          <NavLink path="/" currentPath={currentPath}>
            {t("core.tool.all")}
          </NavLink>
        </nav>

        <div className="ml-auto hidden sm:block">
          <PrivacyDialog />
        </div>
        <div className="ml-auto sm:ml-0">
          <LanguageSwitch />
        </div>

        <details key={currentPath} className="relative lg:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 [&::-webkit-details-marker]:hidden">
            <Menu className="size-5" aria-hidden="true" />
            {t("core.app.menu")}
          </summary>
          <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
            <nav aria-label={t("core.tool.all")} className="grid gap-1">
              <NavLink path="/" currentPath={currentPath}>
                {t("core.app.home")}
              </NavLink>
              {tools.map((tool) => (
                <NavLink key={tool.id} path={`/${tool.id}`} currentPath={currentPath}>
                  {localized(tool.title)}
                </NavLink>
              ))}
            </nav>
            <div className="mt-2 border-t border-slate-200 pt-2 sm:hidden">
              <PrivacyDialog
                trigger={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                  >
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    {t("core.privacy.button")}
                  </Button>
                }
              />
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}

function AppFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="text-pretty">
          {t("core.app.footer")}
        </p>
        <PrivacyDialog />
      </div>
    </footer>
  );
}

export function AppShell({ currentPath, children }: AppShellProps) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-950">
      <a
        href="#/"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
        className="absolute left-4 top-2 z-50 -translate-y-20 rounded-lg bg-white px-4 py-2 font-semibold text-slate-950 shadow-lg focus:translate-y-0"
      >
        {t("core.app.skip")}
      </a>
      <AppHeader currentPath={currentPath} />
      <main id="main-content" className="flex-1" tabIndex={-1}>
        {children}
      </main>
      <AppFooter />
    </div>
  );
}
