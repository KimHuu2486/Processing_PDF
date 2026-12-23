import { useCallback, useSyncExternalStore } from "react";

import {
  LOCALES,
  type Catalog,
  type CoreCatalog,
  type Locale,
  type Localized,
  type Message,
  type MessageParams,
} from "./messages";
import coreEn from "./messages/core.en";
import coreVi from "./messages/core.vi";

type CoreKey = keyof CoreCatalog;

const STORAGE_KEY = "pdf-tools.locale";
const DEFAULT_LOCALE: Locale = "vi";
const PLACEHOLDER =
  /\{(\w+), plural, one \{([^{}]*)\} other \{([^{}]*)\}\}|\{(\w+)\}/g;

const catalogs: Record<Locale, Record<string, string>> = {
  vi: { ...coreVi },
  en: { ...coreEn },
};
const listeners = new Set<() => void>();
let currentLocale: Locale = DEFAULT_LOCALE;

/** Adds the messages of a feature. Call before rendering it. */
export function registerMessages(added: Readonly<Record<Locale, Catalog>>): void {
  for (const locale of LOCALES) Object.assign(catalogs[locale], added[locale]);
}

/**
 * Supports `{name}` and `{count, plural, one {# page} other {# pages}}`.
 * Parameters are inserted in one pass, so file names are never interpreted.
 */
export function formatMessage(locale: Locale, { key, params = {} }: Message): string {
  const template = catalogs[locale][key] ?? catalogs[DEFAULT_LOCALE][key];
  if (template === undefined) return key;
  return template.replace(
    PLACEHOLDER,
    (match, pluralName?: string, one?: string, other?: string, name?: string) => {
      if (pluralName) {
        const count = Number(params[pluralName]);
        const form = new Intl.PluralRules(locale).select(count) === "one" ? one : other;
        return (form ?? "").replaceAll("#", () => String(count));
      }
      return name !== undefined && name in params ? String(params[name]) : match;
    },
  );
}

function applyLocale(locale: Locale): void {
  currentLocale = locale;
  document.documentElement.lang = locale;
  listeners.forEach((listener) => listener());
}

export function setLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Storage can be blocked; the choice then lasts for this page only.
  }
  applyLocale(locale);
}

/** Applies the stored preference. Vietnamese is the default. */
export function initLocale(): void {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked.
  }
  applyLocale(LOCALES.find((locale) => locale === stored) ?? DEFAULT_LOCALE);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * `t` accepts shared keys plus the keys of the catalog given as type argument.
 * `text` renders a message produced elsewhere, such as by an operation.
 */
export function useI18n<C extends Catalog = CoreCatalog>() {
  const locale = useSyncExternalStore(subscribe, () => currentLocale);
  const text = useCallback((message: Message) => formatMessage(locale, message), [locale]);
  const t = useCallback(
    (key: CoreKey | (keyof C & string), params?: MessageParams) =>
      formatMessage(locale, params ? { key, params } : { key }),
    [locale],
  );
  const localized = useCallback((value: Localized) => value[locale], [locale]);
  return { locale, t, text, localized };
}
