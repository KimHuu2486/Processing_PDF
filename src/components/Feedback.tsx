import { AlertCircle, RotateCcw, X } from "lucide-react";
import { isValidElement, type ReactNode } from "react";
import { ProgressBar } from "react-aria-components";

import { cn } from "../lib/cn";
import { useI18n } from "../platform/i18n";
import type { Message } from "../platform/messages";
import { Button, IconButton } from "./Button";
import { ConfirmDialog } from "./Dialog";

function isMessage(value: ReactNode | Message): value is Message {
  return typeof value === "object" && value !== null && !isValidElement(value) && "key" in value;
}

export interface InlineErrorProps {
  /** A Message follows the language even while the error is on screen. */
  message: ReactNode | Message;
  title?: string;
  onDismiss?: () => void;
  className?: string;
}

export function InlineError({
  message,
  title,
  onDismiss,
  className,
}: InlineErrorProps) {
  const { t, text } = useI18n();
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-950",
        className,
      )}
    >
      <AlertCircle
        className="mt-0.5 size-5 shrink-0 text-red-700"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title ?? t("core.error.title")}</p>
        <div className="mt-1 break-words text-pretty text-sm leading-6 text-red-900">
          {isMessage(message) ? text(message) : message}
        </div>
      </div>
      {onDismiss ? (
        <IconButton
          variant="ghost"
          className="size-11 shrink-0 text-red-900 hover:bg-red-100"
          aria-label={t("core.error.dismiss")}
          onPress={onDismiss}
        >
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      ) : null}
    </div>
  );
}

export interface ProcessingProgressProps {
  label?: string;
  value?: number;
  onCancel?: () => void;
  className?: string;
}

export function ProcessingProgress({
  label: givenLabel,
  value,
  onCancel,
  className,
}: ProcessingProgressProps) {
  const { t } = useI18n();
  const label = givenLabel ?? t("core.job.processing");
  const safeValue =
    value === undefined ? undefined : Math.min(100, Math.max(0, value));

  return (
    <ProgressBar
      aria-label={label}
      aria-live="polite"
      value={safeValue}
      minValue={0}
      maxValue={100}
      isIndeterminate={safeValue === undefined}
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-4 shadow-sm",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="text-pretty text-sm font-semibold text-slate-800">
          {label}
        </span>
        {safeValue === undefined ? (
          <span className="text-sm text-slate-500">{t("core.job.wait")}</span>
        ) : (
          <span className="tabular-nums text-sm font-semibold text-slate-700">
            {Math.round(safeValue)}%
          </span>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
        <div
          className={cn(
            "h-full rounded-full bg-brand-600",
            safeValue === undefined && "w-1/3",
          )}
          style={
            safeValue === undefined ? undefined : { width: `${safeValue}%` }
          }
        />
      </div>
      {onCancel ? (
        <div className="mt-4 flex justify-end">
          <Button size="sm" onPress={onCancel}>
            {t("core.job.cancel")}
          </Button>
        </div>
      ) : null}
    </ProgressBar>
  );
}

export interface ResetButtonProps {
  onReset: () => void;
  disabled?: boolean;
}

export function ResetButton({
  onReset,
  disabled = false,
}: ResetButtonProps) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" isDisabled={disabled}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("core.action.reset")}
        </Button>
      }
      title={t("core.reset.title")}
      description={t("core.reset.description")}
      confirmLabel={t("core.reset.confirm")}
      confirmVariant="danger"
      onConfirm={onReset}
    />
  );
}
