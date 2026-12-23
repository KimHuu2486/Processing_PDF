import { Suspense, useEffect, useRef } from "react";

import { ErrorBoundary } from "../components";
import { useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";
import { AppShell } from "./AppShell";
import { HomePage } from "./HomePage";
import { NotFoundPage } from "./NotFoundPage";
import { useHashRoute } from "./useHashRoute";

export function App() {
  const { t, localized } = useI18n();
  const currentPath = useHashRoute();
  const tool = tools.find(({ id }) => currentPath === `/${id}`);
  const previousPath = useRef(currentPath);
  const pageTitle =
    currentPath === "/"
      ? t("core.app.title")
      : t("core.app.tool-title", {
          title: tool ? localized(tool.title) : t("core.not-found.page-title"),
        });

  useEffect(() => {
    document.title = pageTitle;

    if (previousPath.current !== currentPath) {
      window.scrollTo({ top: 0 });
      document.getElementById("main-content")?.focus();
      previousPath.current = currentPath;
    }
  }, [currentPath, pageTitle]);

  let content;
  if (currentPath === "/") {
    content = <HomePage />;
  } else if (tool) {
    content = <tool.Component />;
  } else {
    content = <NotFoundPage />;
  }

  return (
    <AppShell currentPath={currentPath}>
      <ErrorBoundary key={currentPath}>
        <Suspense
          fallback={
            <div
              className="mx-auto flex min-h-80 max-w-7xl items-center justify-center px-4 text-sm font-medium text-slate-600"
              role="status"
            >
              {t("core.app.opening")}
            </div>
          }
        >
          {content}
        </Suspense>
      </ErrorBoundary>
    </AppShell>
  );
}
