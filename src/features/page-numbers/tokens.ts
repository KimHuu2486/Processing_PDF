import type { EdgeTexts } from "./operation";

export const TOKENS = ["page", "total", "date"] as const;
export type Token = (typeof TOKENS)[number];

/** What users see and type, in both languages: the open texts survive a language switch. */
const NAMES = {
  vi: { page: "{trang}", total: "{tổng}", date: "{ngày}" },
  en: { page: "{page}", total: "{total}", date: "{date}" },
} as const;

export const tokenName = (token: Token, locale: keyof typeof NAMES): string => NAMES[locale][token];

/** Rewrites the tokens as the operation knows them. */
export function toOperationText(text: string): string {
  return TOKENS.reduce(
    (result, token) => result.replaceAll(NAMES.vi[token], NAMES.en[token]),
    text.normalize("NFC"),
  );
}

export function toOperationTexts({ left = "", center = "", right = "" }: EdgeTexts): EdgeTexts {
  return { left: toOperationText(left), center: toOperationText(center), right: toOperationText(right) };
}

/** `2026-03-05` for the day on the user's clock. */
export function localDate(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
