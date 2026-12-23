import type { PageComparison } from "./operation";

type Kind = "added" | "removed" | "size" | "text" | "look";

/** What changed on a page, in the order that matters most. */
export function changeKinds({ status, text, regions, sizeChanged }: PageComparison): Kind[] {
  if (status === "added" || status === "removed") return [status];
  const kinds: Kind[] = [];
  if (sizeChanged) kinds.push("size");
  if (text.length > 0) kinds.push("text");
  // Changed words always look different too.
  else if (regions.length > 0 || !sizeChanged) kinds.push("look");
  return kinds;
}

/** Words kept on each side of a change, enough to find the place. */
const CONTEXT_WORDS = 6;

/** Shortens unchanged text to the words next to a change. */
export function shortened(text: string, isFirst: boolean, isLast: boolean): string {
  const words = text.split(/\s+/).filter(Boolean);
  const kept = (isFirst ? 0 : CONTEXT_WORDS) + (isLast ? 0 : CONTEXT_WORDS);
  if (words.length <= kept + 1) return words.join(" ");
  const start = isFirst ? [] : words.slice(0, CONTEXT_WORDS);
  const end = isLast ? [] : words.slice(-CONTEXT_WORDS);
  return [...start, "…", ...end].join(" ");
}
