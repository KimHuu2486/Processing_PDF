import type coreVi from "./messages/core.vi";

/** The only form in which text crosses a worker, engine or error boundary. */
export type MessageParams = Readonly<Record<string, string | number>>;
export interface Message {
  readonly key: string;
  readonly params?: MessageParams;
}

export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type Localized = Readonly<Record<Locale, string>>;
export type Catalog = Readonly<Record<string, string>>;

/**
 * Creates a message builder that only accepts keys of one catalog:
 * `const msg = messagesOf<typeof import("./messages.vi").default>()`.
 */
export function messagesOf<C extends Catalog>() {
  return (key: keyof C & string, params?: MessageParams): Message =>
    params ? { key, params } : { key };
}

export type CoreCatalog = typeof coreVi;

/** Builds a message from the shared catalog. */
export const coreMessage = messagesOf<CoreCatalog>();
