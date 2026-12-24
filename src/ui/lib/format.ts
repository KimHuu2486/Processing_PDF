const NBSP = "\u00a0";
const UNITS = ["B", "KB", "MB", "GB"];

export function formatNumber(value: number, locale: string, maximumFractionDigits = 0) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
}

/** `8,2 MB` in vi, `8.2 MB` in en. The space does not break. */
export function formatBytes(bytes: number, locale: string) {
  let value = bytes;
  let unit = 0;
  while (unit < UNITS.length - 1 && Math.round(value * 10) / 10 >= 1024) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${formatNumber(value, locale, digits)}${NBSP}${UNITS[unit]}`;
}

export function formatPercent(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { style: "percent" }).format(value / 100);
}

export function formatElapsed(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Accepts either decimal mark, because phone keypads do not always follow the page language. */
export function parseDecimal(text: string): number | null {
  const compact = text.replace(/\s/g, "");
  return /^-?\d+([.,]\d+)?$/.test(compact) ? Number(compact.replace(",", ".")) : null;
}
