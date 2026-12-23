/** Document details that can be edited. Free of PDF engines, for operation inputs. */
export const DETAIL_KEYS = ["title", "author", "subject", "keywords", "creator", "producer"] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type EditableDetails = Partial<Record<DetailKey, string>>;
