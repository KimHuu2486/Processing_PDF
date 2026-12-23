import { useCallback, useEffect, useState } from "react";

import {
  applyThemeChoice,
  paintTheme,
  readThemeChoice,
  watchSystemTheme,
  type ThemeChoice,
} from "./theme";

export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState(readThemeChoice);

  useEffect(() => {
    if (choice === "system") return watchSystemTheme(() => paintTheme("system"));
  }, [choice]);

  const change = useCallback((next: ThemeChoice) => {
    applyThemeChoice(next);
    setChoice(next);
  }, []);

  return [choice, change];
}
