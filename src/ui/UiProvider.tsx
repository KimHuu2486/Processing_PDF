import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components";

import type { UiStrings } from "./strings";
import { UiStringsContext } from "./uiContext";

export function UiProvider({ strings, children }: { strings: UiStrings; children: ReactNode }) {
  return (
    <I18nProvider locale={strings.locale}>
      <UiStringsContext value={strings}>{children}</UiStringsContext>
    </I18nProvider>
  );
}
