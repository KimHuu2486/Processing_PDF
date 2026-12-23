import { useEffect, useRef } from "react";

import { cn } from "../../lib/cn";
import type { ToolCategory } from "../tools";
import { useStrings } from "../uiContext";

export interface CategoryNavProps {
  categories: readonly ToolCategory[];
  current: string | null;
  onSelect: (id: string) => void;
}

/**
 * Scrolling tabs below 1024, a rail from 1024. These are buttons, not `#section` links, because
 * the hash belongs to the router.
 */
export function CategoryNav({ categories, current, onSelect }: CategoryNavProps) {
  const strings = useStrings();
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const element = list.current;
    const active = element?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!element || !active) return;
    element.scrollTo({ left: active.offsetLeft - element.offsetLeft - 16 });
  }, [current]);

  return (
    <nav
      aria-label={strings.categories}
      className="sticky top-14 z-10 -mx-4 border-b border-border bg-bg md:-mx-6 lg:top-20 lg:mx-0 lg:w-50 lg:shrink-0 lg:self-start lg:border-0"
    >
      <ul
        ref={list}
        className="flex overflow-x-auto overscroll-x-contain px-1 [scrollbar-width:none] md:px-3 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0"
      >
        {categories.map((category) => {
          const isCurrent = category.id === current;
          return (
            <li key={category.id} className="shrink-0">
              <button
                type="button"
                aria-current={isCurrent}
                onClick={() => onSelect(category.id)}
                className={cn(
                  "min-h-12 cursor-pointer border-b-2 border-transparent px-3 text-left text-base whitespace-nowrap text-text-2 transition-colors duration-120 ease-ui hover:text-text focus-visible:-outline-offset-2",
                  "lg:min-h-9 lg:w-full lg:rounded-md lg:border-0 lg:py-1.5 lg:whitespace-normal lg:hover:bg-text/8",
                  isCurrent && "border-text text-text lg:bg-text/8",
                )}
              >
                {category.title}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
