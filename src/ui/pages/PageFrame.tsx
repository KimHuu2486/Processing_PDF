import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

export interface PageFrameProps {
  /** Space the page must fit into, in CSS pixels. */
  boxWidth: number;
  boxHeight: number;
  /** Width divided by height of the unrotated page. */
  aspect?: number;
  rotation?: number;
  className?: string;
  children: ReactNode;
}

/** Fits a page into a box and turns it. Pages stay white in dark mode. */
export function PageFrame({
  boxWidth,
  boxHeight,
  aspect = 210 / 297,
  rotation = 0,
  className,
  children,
}: PageFrameProps) {
  const isSideways = rotation % 180 !== 0;
  const shownAspect = isSideways ? 1 / aspect : aspect;
  const width = Math.min(boxWidth, boxHeight * shownAspect);
  const height = width / shownAspect;
  return (
    <span
      className={cn("relative block overflow-hidden rounded-sm bg-white ring-1 ring-border", className)}
      style={{ width, height }}
    >
      <span
        className="pointer-events-none absolute top-1/2 left-1/2 block"
        style={{
          width: isSideways ? height : width,
          height: isSideways ? width : height,
          transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
        }}
      >
        {children}
      </span>
    </span>
  );
}
