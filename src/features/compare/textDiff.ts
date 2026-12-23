import type { TextChange } from "./operation";

/** Beyond this many edits the texts have little in common; finding them all would take too long. */
const MAX_EDITS = 2000;

/** Shortest edit script between two word lists (Myers, 1986), or null beyond MAX_EDITS. */
function editScript(before: readonly string[], after: readonly string[]): TextChange["kind"][] | null {
  const [n, m] = [before.length, after.length];
  const limit = Math.min(n + m, MAX_EDITS);
  const offset = limit + 1;
  /** Furthest position in `before` per diagonal. */
  const furthest = new Int32Array(2 * limit + 3);
  const history: Int32Array[] = [];
  const goesDown = (reach: Int32Array, k: number, d: number, middle: number) =>
    k === -d || (k !== d && reach[middle + k - 1] < reach[middle + k + 1]);

  for (let d = 0; d <= limit; d += 1) {
    history.push(furthest.slice(offset - d - 1, offset + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = goesDown(furthest, k, d, offset) ? furthest[offset + k + 1] : furthest[offset + k - 1] + 1;
      while (x < n && x - k < m && before[x] === after[x - k]) x += 1;
      furthest[offset + k] = x;
      if (x >= n && x - k >= m) return trace(d);
    }
  }
  return null;

  function trace(edits: number): TextChange["kind"][] {
    const script: TextChange["kind"][] = [];
    let [x, y] = [n, m];
    for (let d = edits; d >= 0; d -= 1) {
      const reach = history[d];
      const middle = d + 1;
      const k = x - y;
      const down = goesDown(reach, k, d, middle);
      const startX = d === 0 ? 0 : down ? reach[middle + k + 1] : reach[middle + k - 1] + 1;
      while (x > startX && y > startX - k) {
        script.push("same");
        x -= 1;
        y -= 1;
      }
      if (d === 0) break;
      script.push(down ? "added" : "removed");
      if (down) y -= 1;
      else x -= 1;
    }
    return script.reverse();
  }
}

/** Changes in reading order; what was removed comes before what replaced it. Empty if equal. */
export function diffWords(before: readonly string[], after: readonly string[]): TextChange[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  if (start === before.length && start === after.length) return [];
  let end = 0;
  const shorter = Math.min(before.length, after.length) - start;
  while (end < shorter && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
  const oldWords = before.slice(start, before.length - end);
  const newWords = after.slice(start, after.length - end);
  const script = editScript(oldWords, newWords) ??
    [...oldWords.map(() => "removed" as const), ...newWords.map(() => "added" as const)];

  const changes: { kind: TextChange["kind"]; words: string[] }[] = [];
  const add = (kind: TextChange["kind"], words: readonly string[]) => {
    if (words.length === 0) return;
    const last = changes.at(-1);
    if (last?.kind === kind) last.words.push(...words);
    else changes.push({ kind, words: [...words] });
  };
  add("same", before.slice(0, start));
  let [x, y] = [0, 0];
  for (let index = 0; index < script.length; ) {
    if (script[index] === "same") {
      add("same", [oldWords[x]]);
      x += 1;
      y += 1;
      index += 1;
      continue;
    }
    const [fromX, fromY] = [x, y];
    for (; index < script.length && script[index] !== "same"; index += 1) {
      if (script[index] === "removed") x += 1;
      else y += 1;
    }
    add("removed", oldWords.slice(fromX, x));
    add("added", newWords.slice(fromY, y));
  }
  add("same", before.slice(before.length - end));
  return changes.map(({ kind, words }) => ({ kind, text: words.join(" ") }));
}
