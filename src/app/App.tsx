import { Suspense, useEffect, useState, type ReactNode } from "react";

import { useI18n } from "../platform/i18n";
import { serverTransport } from "../platform/instance";
import { missingTools, tools, type RegisteredTool } from "../platform/registry";
import { AppPage } from "./AppPage";
import { AppUi } from "./AppUi";
import { ErrorBoundary } from "./ErrorBoundary";
import { HiddenToolPage } from "./HiddenToolPage";
import { HomePage } from "./HomePage";
import { LeaveDialog } from "./LeaveDialog";
import { useAvailableTools } from "./localOnly";
import { MissingToolPage } from "./MissingToolPage";
import { NotFoundPage } from "./NotFoundPage";
import { recordRecent } from "./preferences";
import { PrivacyPage } from "./PrivacyPage";
import { UploadConsentDialog } from "./UploadConsentDialog";
import { answerLeaving, useHashRoute, useLeaving } from "./useHashRoute";

/** Starts a new page at the top with focus on its content. Runs once the page has loaded. */
function Arrival() {
  useEffect(() => {
    window.scrollTo({ top: 0 });
    document.getElementById("main")?.focus({ preventScroll: true });
  }, []);
  return null;
}

function ToolRoute({ tool }: { tool: RegisteredTool }) {
  const { id } = tool;
  useEffect(() => recordRecent(id), [id]);
  return <tool.Component />;
}

function Opening() {
  const { t } = useI18n();
  return (
    <AppPage>
      <main id="main" tabIndex={-1} className="mx-auto flex-1 px-4 py-8 text-text-2 outline-none">
        <p role="status">{t("core.app.opening")}</p>
      </main>
    </AppPage>
  );
}

export function App() {
  const { t, localized } = useI18n();
  const route = useHashRoute();
  const available = useAvailableTools();
  const isLeaving = useLeaving();
  const [startRoute] = useState(route);
  const [hasNavigated, setHasNavigated] = useState(false);
  if (route !== startRoute && !hasNavigated) setHasNavigated(true);
  // Woken on arrival, so that the server is ready, or nearly, when a tool needs it. Does nothing
  // without a server or in Local-only Mode.
  useEffect(() => serverTransport.prewarm(), []);
  const tool = tools.find(({ id }) => route === `/${id}`);
  const missing = missingTools.find(({ id }) => route === `/${id}`);

  let title: string;
  let page: ReactNode;
  if (route === "/") {
    title = t("core.app.title");
    page = <HomePage />;
  } else if (tool) {
    title = t("core.app.tool-title", { title: localized(tool.title) });
    page = available.includes(tool) ? (
      <ToolRoute tool={tool} />
    ) : (
      <HiddenToolPage title={localized(tool.title)} />
    );
  } else if (missing) {
    title = t("core.app.tool-title", { title: localized(missing.title) });
    page = <MissingToolPage title={localized(missing.title)} />;
  } else if (route === "/privacy") {
    title = t("core.app.tool-title", { title: t("core.privacy.title") });
    page = <PrivacyPage />;
  } else {
    title = t("core.app.tool-title", { title: t("core.not-found.title") });
    page = <NotFoundPage />;
  }

  useEffect(() => {
    document.title = title;
  }, [title]);

  return (
    <AppUi>
      <ErrorBoundary key={route}>
        <Suspense fallback={<Opening />}>
          {page}
          {hasNavigated && <Arrival />}
        </Suspense>
      </ErrorBoundary>
      <UploadConsentDialog />
      <LeaveDialog isOpen={isLeaving} onAnswer={answerLeaving} />
    </AppUi>
  );
}
