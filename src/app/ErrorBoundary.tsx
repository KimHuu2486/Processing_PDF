import { Component, type ErrorInfo, type ReactNode } from "react";

import { offline } from "../offline/instance";
import { refreshCode } from "../offline/refreshCode";
import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";
import { hasWaitingFiles } from "./openFiles";

/** What browsers say when code of the page does not load, for example of a build that is gone. */
const MISSING_CODE = /dynamically imported module|Importing a module script failed|Unable to preload/i;

const isCodeMissing = (error: Error) => MISSING_CODE.test(error.message);

/**
 * Browsers drop requests when a device changes its network, and then remember the failure until the
 * page is loaded again. So the page does that by itself, but only once in a row and never while a
 * file is on its way to the tool.
 */
function canReload(error: Error) {
  const [load] = performance.getEntriesByType?.("navigation") ?? [];
  return (
    isCodeMissing(error) &&
    navigator.onLine &&
    !hasWaitingFiles() &&
    load !== undefined &&
    (load as PerformanceNavigationTiming).type !== "reload"
  );
}

function CrashPage({ isMissing }: { isMissing: boolean }) {
  const { t } = useI18n();
  return (
    <TextPage title={t(isMissing ? "core.crash.files.title" : "core.crash.title")}>
      <p role="alert" className="mt-1 text-text-2">
        {t(isMissing ? "core.crash.files.description" : "core.crash.description")}
      </p>
      <Button variant="primary" className="mt-6" onPress={() => (isMissing ? void refreshCode().then(offline.applyUpdate) : offline.applyUpdate())}>
        {t("core.crash.reload")}
      </Button>
    </TextPage>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; isReloading: boolean }> {
  state: { error: Error | null; isReloading: boolean } = { error: null, isReloading: false };

  static getDerivedStateFromError(error: Error) {
    return { error, isReloading: canReload(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("The page crashed", error, info);
    if (!this.state.isReloading) return;
    void refreshCode().then((isOnline) => {
      if (isOnline) offline.applyUpdate();
      else this.setState({ isReloading: false });
    });
  }

  render() {
    const { error, isReloading } = this.state;
    if (isReloading) return null;
    return error ? <CrashPage isMissing={isCodeMissing(error)} /> : this.props.children;
  }
}
