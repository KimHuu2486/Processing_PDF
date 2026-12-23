import type { ReactNode } from "react";

import { AppPage } from "../../app/AppPage";
import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import { SimpleToolLayout } from "../../ui/layouts/SimpleToolLayout";
import type { ToolHistory } from "../../ui/layouts/ToolHeader";
import { useToolHeader } from "./useToolHeader";

export interface ToolPageProps {
  tool: ToolManifest;
  /** No file yet: only the name, the description and the file picker. */
  isEmpty: boolean;
  /** For example "3 files, 24 pages, 8.2 MB". */
  summary?: string;
  /** Undo and redo, for tools where the user builds something. */
  history?: ToolHistory;
  /** Files first, then the settings. */
  children: ReactNode;
  /** A JobAction. Hidden while the tool is empty. */
  action: ReactNode;
}

/** Page of a simple tool, and of every tool that has no file yet. */
export function ToolPage({ tool, isEmpty, summary, history, children, action }: ToolPageProps) {
  const { localized } = useI18n();
  return (
    <AppPage>
      <SimpleToolLayout
        {...useToolHeader(tool)}
        description={localized(tool.description)}
        isEmpty={isEmpty}
        summary={summary}
        history={isEmpty ? undefined : history}
        action={isEmpty ? undefined : action}
      >
        {children}
      </SimpleToolLayout>
    </AppPage>
  );
}
