import type { PageNumberPosition, PageRange } from "../../pdf/types";
import type { Locale } from "../../platform/messages";
import { fillTokens, formatDate, type Edges } from "./edgeLayout";
import { formatNumber, MAX_STYLED_NUMBER, type NumberStyle } from "./numberStyles";
import type { EdgeTexts } from "./operation";
import { localDate, toOperationText, toOperationTexts, tokenName } from "./tokens";

export type Mode = "numbers" | "header-footer";

/** The settings of both modes, so that switching between them loses nothing. */
export interface Settings {
  mode: Mode;
  range: PageRange;
  startNumber: number;
  facingPages: boolean;
  fontSize: number;
  marginMm: number;
  position: PageNumberPosition;
  style: NumberStyle;
  prefix: string;
  suffix: string;
  withTotal: boolean;
  header: Required<EdgeTexts>;
  footer: Required<EdgeTexts>;
  /** Empty for the day on which the tool runs. */
  date: string;
}

const NO_TEXTS = { left: "", center: "", right: "" };

export const defaults = (locale: Locale): Settings => ({
  mode: "numbers",
  range: { start: 1, end: 1 },
  startNumber: 1,
  facingPages: false,
  fontSize: 12,
  marginMm: 10,
  position: "bottom-center",
  style: "decimal",
  prefix: "",
  suffix: "",
  withTotal: false,
  header: NO_TEXTS,
  footer: { ...NO_TEXTS, center: `${tokenName("page", locale)} / ${tokenName("total", locale)}` },
  date: "",
});

export const textsOf = ({ header, footer }: Settings): string[] =>
  [header, footer].flatMap((edge) => Object.values(edge));

export const hasDate = (settings: Settings): boolean =>
  textsOf(settings).some((text) => toOperationText(text).includes(tokenName("date", "en")));

export const templateOf = ({ prefix, suffix, withTotal }: Settings): string =>
  `${prefix}{page}${withTotal ? " / {total}" : ""}${suffix}`;

export const hasStyleProblem = ({ style, startNumber, range }: Settings): boolean =>
  style !== "decimal" && (startNumber < 1 || startNumber + range.end - range.start > MAX_STYLED_NUMBER);

export const isInRange = ({ range }: Settings, page: number): boolean => page >= range.start && page <= range.end;

/** What the result will say at the edges of a page. */
export function edgesOf(settings: Settings, page: number, pageCount: number, locale: Locale): Edges {
  const { mode, range, startNumber, position, style, date } = settings;
  if (!isInRange(settings, page) || range.start > range.end) return {};
  const number = startNumber + page - range.start;
  if (mode === "numbers") {
    if (hasStyleProblem(settings)) return {};
    const [edge, place] = position.split("-");
    const text = fillTokens(templateOf(settings), {
      page: formatNumber(number, style),
      total: formatNumber(startNumber + range.end - range.start, style),
    });
    return { [edge]: { [place]: text } };
  }
  const values = {
    page: String(number),
    total: String(pageCount),
    date: formatDate(date || localDate(), locale),
  };
  const fill = (texts: EdgeTexts): EdgeTexts =>
    Object.fromEntries(Object.entries(toOperationTexts(texts)).map(([place, text]) => [place, fillTokens(text, values)]));
  return { top: fill(settings.header), bottom: fill(settings.footer) };
}
