import type { ReactNode } from "react";

import { cn } from "../../lib/cn";
import { useKeyboardInset } from "../lib/useKeyboardInset";
import { Button } from "../primitives/Button";
import { useStrings } from "../uiContext";

export interface BottomBarProps {
  children: ReactNode;
  className?: string;
}

/** Bar at the bottom of a tool. While the on-screen keyboard is open it only offers Done. */
export function BottomBar({ children, className }: BottomBarProps) {
  const strings = useStrings();
  const keyboard = useKeyboardInset();
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 border-t border-border bg-surface pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        className,
        keyboard.isOpen && "py-0",
      )}
      style={keyboard.isOpen ? { transform: `translateY(-${keyboard.inset}px)` } : undefined}
    >
      <div hidden={keyboard.isOpen}>{children}</div>
      {keyboard.isOpen && (
        <div className="flex justify-end">
          <Button
            variant="quiet"
            onPress={() => (document.activeElement as HTMLElement | null)?.blur()}
          >
            {strings.done}
          </Button>
        </div>
      )}
    </div>
  );
}
