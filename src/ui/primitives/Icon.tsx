import type { ComponentType } from "react";

import { cn } from "../../lib/cn";

export type IconComponent = ComponentType<{
  className?: string;
  size?: number | string;
  strokeWidth?: number | string;
  "aria-hidden"?: boolean;
}>;

/** One size and stroke for every icon. Always decorative: the label beside it carries the name. */
export function Icon({ icon: Glyph, className }: { icon: IconComponent; className?: string }) {
  return (
    <Glyph aria-hidden size={20} strokeWidth={1.75} className={cn("shrink-0 text-text-2", className)} />
  );
}
