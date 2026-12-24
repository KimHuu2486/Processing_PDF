import { useMemo, type ReactNode } from "react";

import { useI18n } from "../platform/i18n";
import { UiProvider } from "../ui/UiProvider";
import { uiStrings } from "./uiStrings";

/** The shared components in the current language. */
export function AppUi({ children }: { children: ReactNode }) {
  const { locale, t } = useI18n();
  const strings = useMemo(() => uiStrings({ locale, t }), [locale, t]);
  return <UiProvider strings={strings}>{children}</UiProvider>;
}
