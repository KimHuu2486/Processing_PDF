import { Component, type ErrorInfo, type ReactNode } from "react";

import { offline } from "../offline/instance";
import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";

/** What browsers say when code of the page does not load, for example of a build that is gone. */
const MISSING_CODE = /dynamically imported module|Importing a module script failed|Unable to preload/i;

function CrashPage({ isCodeMissing }: { isCodeMissing: boolean }) {
  const { t } = useI18n();
  return (
    <TextPage title={t(isCodeMissing ? "core.crash.files.title" : "core.crash.title")}>
      <p role="alert" className="mt-1 text-text-2">
        {t(isCodeMissing ? "core.crash.files.description" : "core.crash.description")}
      </p>
      <Button variant="primary" className="mt-6" onPress={offline.applyUpdate}>
        {t("core.crash.reload")}
      </Button>
    </TextPage>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("The page crashed", error, info);
  }

  render() {
    const { error } = this.state;
    return error ? <CrashPage isCodeMissing={MISSING_CODE.test(error.message)} /> : this.props.children;
  }
}
