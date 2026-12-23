import { Component, type ErrorInfo, type ReactNode } from "react";

import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { TextPage } from "./AppPage";

function CrashPage() {
  const { t } = useI18n();
  return (
    <TextPage title={t("core.crash.title")}>
      <p role="alert" className="mt-1 text-text-2">
        {t("core.crash.description")}
      </p>
      <Button variant="primary" className="mt-6" onPress={() => window.location.reload()}>
        {t("core.crash.reload")}
      </Button>
    </TextPage>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("The page crashed", error, info);
  }

  render() {
    return this.state.hasError ? <CrashPage /> : this.props.children;
  }
}
