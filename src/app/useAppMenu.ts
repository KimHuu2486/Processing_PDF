import { Download, LayoutGrid, ShieldCheck, Workflow } from "lucide-react";

import { installPrompt, useCanInstall } from "../offline/instance";
import { setLocale, useI18n } from "../platform/i18n";
import { LOCALES, type Locale } from "../platform/messages";
import { tools } from "../platform/registry";
import type { MenuSectionData } from "../ui/primitives/Menu";
import type { ThemeChoice } from "../ui/theme/theme";
import { useTheme } from "../ui/theme/useTheme";
import { setLocalOnly, useLocalOnly } from "./localOnly";
import { goToRoute } from "./useHashRoute";

/** Each language is named in itself. */
const LANGUAGE_NAMES: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };
const THEMES = ["system", "light", "dark"] as const satisfies readonly ThemeChoice[];

const canUpload = tools.some(({ execution }) => execution !== "local");

/** Entries of the header menu. Screens without a header add them to their own menu. */
export function useAppMenu(): MenuSectionData[] {
  const { t, locale } = useI18n();
  const [theme, setTheme] = useTheme();
  const canInstall = useCanInstall();
  const localOnly = useLocalOnly();
  return [
    {
      id: "app",
      items: [
        { id: "tools", label: t("core.menu.tools"), icon: LayoutGrid, href: "#/" },
        { id: "workflows", label: t("core.menu.workflows"), icon: Workflow, href: "#/workflows" },
        { id: "privacy", label: t("core.menu.privacy"), icon: ShieldCheck, href: "#/privacy" },
        ...(canInstall
          ? [{ id: "install", label: t("core.menu.install"), icon: Download, onAction: installPrompt.show }]
          : []),
      ],
    },
    ...(canUpload
      ? [
          {
            id: "uploads",
            title: t("core.menu.uploads"),
            selection: {
              value: localOnly === "on" ? "block" : "ask",
              onChange: (id: string) => {
                setLocalOnly(id === "block");
                // Turning it off needs a reload, which that page explains and offers.
                if (id === "ask" && localOnly === "on") goToRoute("/privacy");
              },
            },
            items: (["ask", "block"] as const).map((id) => ({ id, label: t(`core.menu.uploads.${id}`) })),
          },
        ]
      : []),
    {
      id: "theme",
      title: t("core.menu.theme"),
      selection: { value: theme, onChange: (id) => setTheme(id as ThemeChoice) },
      items: THEMES.map((id) => ({ id, label: t(`core.menu.theme.${id}`) })),
    },
    {
      id: "language",
      title: t("core.menu.language"),
      selection: { value: locale, onChange: (id) => setLocale(id as Locale) },
      items: LOCALES.map((id) => ({ id, label: LANGUAGE_NAMES[id] })),
    },
  ];
}
