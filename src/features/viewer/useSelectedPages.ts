import { useEffect, useState } from "react";

const pageOf = (node: Node | null): number | null => {
  const element = node instanceof Element ? node : node?.parentElement;
  const page = element?.closest("[data-page]")?.getAttribute("data-page");
  return page == null ? null : Number(page);
};

/**
 * First and last page of the selected text. These pages and those between them must stay in the
 * document while the user scrolls, or the copied text would miss them.
 */
export function useSelectedPages(root: () => HTMLElement | null): readonly [number, number] | null {
  const [range, setRange] = useState<readonly [number, number] | null>(null);
  useEffect(() => {
    const read = () => {
      const selection = document.getSelection();
      const isInside = selection && !selection.isCollapsed && root()?.contains(selection.anchorNode);
      const from = isInside ? pageOf(selection.anchorNode) : null;
      const to = isInside ? pageOf(selection.focusNode) : null;
      setRange((old) => {
        if (from === null) return null;
        const next = [Math.min(from, to ?? from), Math.max(from, to ?? from)] as const;
        return old && old[0] === next[0] && old[1] === next[1] ? old : next;
      });
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [root]);
  return range;
}
