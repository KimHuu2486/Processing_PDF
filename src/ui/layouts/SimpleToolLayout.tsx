import type { ReactNode } from "react";

import { BottomBar } from "./BottomBar";
import { ToolHeader, type ToolHeaderProps } from "./ToolHeader";

export interface SimpleToolLayoutProps extends Omit<ToolHeaderProps, "look" | "documentName"> {
  /** Shown only while there is no file. */
  description: string;
  isEmpty?: boolean;
  /** For example "3 files, 24 pages, 8.2 MB". */
  summary?: string;
  /** Files first, then the settings. */
  children: ReactNode;
  /** The ActionBar. Leave out while there is no file. */
  action?: ReactNode;
}

/** One 720 px column at every width. */
export function SimpleToolLayout({
  description,
  isEmpty = false,
  summary,
  children,
  action,
  ...header
}: SimpleToolLayoutProps) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-192 flex-1 flex-col px-4 pt-4 outline-none md:px-6 md:pt-8"
    >
      <ToolHeader {...header} look={isEmpty ? "hero" : "page"} />
      <p className="mt-1 text-text-2">{isEmpty ? description : summary}</p>
      <div className="mt-4 grid min-w-0 gap-6 pb-6">{children}</div>
      {action && <BottomBar className="-mx-4 mt-auto px-4 md:mx-0 md:mt-0 md:bg-bg md:px-0">{action}</BottomBar>}
    </main>
  );
}
