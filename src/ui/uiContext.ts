import { createContext, useContext } from "react";

import type { UiStrings } from "./strings";

export const UiStringsContext = createContext<UiStrings | null>(null);

export function useStrings(): UiStrings {
  const strings = useContext(UiStringsContext);
  if (!strings) throw new Error("UI components must be rendered inside <UiProvider>.");
  return strings;
}
