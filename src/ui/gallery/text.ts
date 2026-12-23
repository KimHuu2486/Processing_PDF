export type Language = "vi" | "en";

/** Picks the text of the gallery's own sample content. */
export const pick =
  (language: Language) =>
  (vi: string, en: string): string =>
    language === "vi" ? vi : en;

export const longName = (language: Language) =>
  language === "vi"
    ? "Hợp đồng thuê nhà và phụ lục sửa đổi bổ sung lần thứ ba giữa bên cho thuê và bên thuê năm 2026.pdf"
    : "Residential_tenancy_agreement_with_third_amendment_and_supplementary_schedules_signed_2026.pdf";
