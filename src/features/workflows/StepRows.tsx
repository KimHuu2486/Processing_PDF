import { ArrowDown, ArrowUp, CircleAlert, Ellipsis, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "../../lib/cn";
import { useI18n } from "../../platform/i18n";
import type { Catalog } from "../../platform/messages";
import { useIsCompact } from "../../ui/lib/useMediaQuery";
import { IconButton } from "../../ui/primitives/IconButton";
import { Menu } from "../../ui/primitives/Menu";
import type { WorkflowMessages } from "./runWorkflow";
import { stepOf, toolOf, type WorkflowStep } from "./workflow";

export interface StepRowsProps {
  steps: readonly WorkflowStep[];
  /** The step whose options are shown beside the list. */
  selectedId: string | null;
  /** What is wrong with a step, by its id. */
  problems: ReadonlyMap<string, string>;
  isDisabled: boolean;
  onSelect: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}

/** The steps in their order, each with its options in a few words. */
export function StepRows({ steps, selectedId, problems, isDisabled, onSelect, onMove, onRemove }: StepRowsProps) {
  const { t, localized } = useI18n<WorkflowMessages>();
  const { t: say, locale } = useI18n<Catalog>();
  const isCompact = useIsCompact();
  const list = useRef<HTMLOListElement>(null);
  const focusRow = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // The pressed button is gone or disabled after a step moved to the end or was removed.
  useLayoutEffect(() => {
    if (focusRow.current === null) return;
    const row = list.current?.children[Math.min(focusRow.current, steps.length - 1)];
    focusRow.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && !(active as HTMLButtonElement).disabled) return;
    row?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [steps]);

  function move(from: number, to: number) {
    focusRow.current = to;
    onMove(from, to);
    setAnnouncement(t("workflows.changed", { step: from + 1, to: to + 1 }));
  }
  function remove(id: string, index: number) {
    focusRow.current = index;
    onRemove(id);
  }

  return (
    <>
      <ol ref={list} aria-label={t("workflows.steps")} className="min-w-0 rounded-md border border-border bg-surface">
        {steps.map(({ id, tool, settings }, index) => {
          const step = index + 1;
          const title = localized(toolOf(tool).title);
          const summary = stepOf(tool).summary(settings, say, locale);
          const problem = problems.get(id);
          return (
            <li
              key={id}
              className="flex min-w-0 items-center gap-1 border-b border-border py-1 pr-1 last:border-b-0"
            >
              <button
                type="button"
                aria-label={t("workflows.open-step", { step, tool: title })}
                aria-current={id === selectedId ? "true" : undefined}
                aria-describedby={`${id}-about`}
                disabled={isDisabled}
                onClick={() => onSelect(id)}
                className={cn(
                  "flex min-h-13 min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-md px-3 py-1.5 text-left hover:bg-text/8 disabled:cursor-default",
                  id === selectedId && "lg:bg-text/8",
                )}
              >
                <span className="w-5 shrink-0 text-right text-text-2 tabular-nums">{step}</span>
                <span className="grid min-w-0">
                  <span className="font-medium">{title}</span>
                  <span id={`${id}-about`} className="grid min-w-0 text-sm text-text-2">
                    {summary && <span className="wrap-anywhere">{summary}</span>}
                    {problem && (
                      <span className="flex items-start gap-1 text-danger">
                        <CircleAlert aria-hidden size={16} strokeWidth={1.75} className="mt-0.5 shrink-0" />
                        <span className="min-w-0">{problem}</span>
                      </span>
                    )}
                  </span>
                </span>
              </button>
              {isCompact ? (
                <Menu
                  title={t("workflows.step", { step, tool: title })}
                  sections={[
                    {
                      id: "step",
                      items: [
                        ...(index > 0
                          ? [{ id: "up", label: t("workflows.up"), icon: ArrowUp, onAction: () => move(index, index - 1) }]
                          : []),
                        ...(step < steps.length
                          ? [{ id: "down", label: t("workflows.down"), icon: ArrowDown, onAction: () => move(index, index + 1) }]
                          : []),
                        { id: "remove", label: t("workflows.delete"), icon: X, onAction: () => remove(id, index) },
                      ],
                    },
                  ]}
                  trigger={
                    <IconButton label={t("workflows.more", { step })} icon={Ellipsis} isDisabled={isDisabled} />
                  }
                />
              ) : (
                <>
                  <IconButton
                    label={t("workflows.move-up", { step })}
                    icon={ArrowUp}
                    isDisabled={isDisabled || index === 0}
                    onPress={() => move(index, index - 1)}
                  />
                  <IconButton
                    label={t("workflows.move-down", { step })}
                    icon={ArrowDown}
                    isDisabled={isDisabled || step === steps.length}
                    onPress={() => move(index, index + 1)}
                  />
                  <IconButton
                    label={t("workflows.remove", { step })}
                    icon={X}
                    isDisabled={isDisabled}
                    onPress={() => remove(id, index)}
                  />
                </>
              )}
            </li>
          );
        })}
      </ol>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
