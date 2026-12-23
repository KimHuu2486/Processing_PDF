// Free of the PDF engine: the preview uses the same layout as the operations.
import type { Locale } from "../../platform/messages";
import type { EdgeTexts } from "./operation";

const PLACES = ["left", "center", "right"] as const;
/** Space between texts on one line, relative to the font size. */
const GAP = 1;
/** Distance from the baseline to the top of a line without high accents. */
const ASCENT = 0.8;
const DESCENT = 0.2;

export interface Edges {
  readonly top?: EdgeTexts;
  readonly bottom?: EdgeTexts;
}

export interface EdgeLayoutOptions {
  readonly fontSize: number;
  readonly margin: number;
  /** Swaps left and right. */
  readonly mirrored: boolean;
}

/** In points from the lower left corner of the page as displayed; y is the baseline. */
export interface EdgeLine {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** Replaces known tokens in one pass, so that values are never interpreted. */
export function fillTokens(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (match, token: string) => (Object.hasOwn(values, token) ? values[token] : match));
}

/** Writes a date such as `2026-03-05` the way readers of the language do. */
export function formatDate(date: string, locale: Locale): string {
  const options: Intl.DateTimeFormatOptions =
    locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" };
  // Midnight UTC shown in UTC: the day never shifts with the time zone.
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

/** Texts that would overlap are shrunk. Null if the page has no room between the margins. */
export function layOutEdgeTexts(
  page: { readonly width: number; readonly height: number },
  edges: Edges,
  widthOf: (text: string, size: number) => number,
  { fontSize, margin, mirrored }: EdgeLayoutOptions,
): EdgeLine[] | null {
  const available = page.width - 2 * margin;
  if (available < fontSize || page.height - 2 * margin < fontSize) return null;
  return (["top", "bottom"] as const).flatMap((edge) => {
    const entries = PLACES.flatMap((place) => {
      const text = edges[edge]?.[place]?.trim();
      const side = mirrored && place !== "center" ? (place === "left" ? "right" : "left") : place;
      return text ? [{ text, side, width: widthOf(text, fontSize) }] : [];
    });
    const hasCenter = entries.some(({ side }) => side === "center");
    const gap = GAP * fontSize;
    // The centre text needs equal room on both sides.
    const slot = entries.length === 1
      ? available
      : hasCenter ? (available - 2 * gap) / 3 : (available - gap) / 2;
    const sideWidths = entries.filter(({ side }) => side !== "center").map(({ width }) => width);
    const centerWidth = entries.find(({ side }) => side === "center")?.width ?? 0;
    const fits = hasCenter
      ? centerWidth / 2 + gap + Math.max(0, ...sideWidths) <= available / 2 || entries.length === 1 && centerWidth <= available
      : sideWidths.reduce((sum, width) => sum + width, 0) + gap * (entries.length - 1) <= available;
    return entries.map(({ text, side, width }): EdgeLine => {
      const scale = fits ? 1 : Math.min(1, slot / width);
      const drawn = width * scale;
      return {
        text,
        x: side === "left" ? margin : side === "right" ? page.width - margin - drawn : (page.width - drawn) / 2,
        y: edge === "top" ? page.height - margin - ASCENT * fontSize : margin + DESCENT * fontSize,
        size: fontSize * scale,
      };
    });
  });
}
