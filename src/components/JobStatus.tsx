import { CheckCircle2, Download, RotateCcw } from "lucide-react";
import { useId } from "react";
import { Link } from "react-aria-components";

import { cn } from "../lib/cn";
import { useI18n } from "../platform/i18n";
import { toPercent, type Progress } from "../platform/job";
import { coreMessage, type Message } from "../platform/messages";
import type { JobView } from "../platform/useJob";
import { Button } from "./Button";
import { InlineError, ProcessingProgress } from "./Feedback";
import { formatBytes } from "./formatBytes";

const PHASE_MESSAGES: Record<Progress["phase"], Message> = {
  queued: coreMessage("core.job.queued"),
  uploading: coreMessage("core.job.uploading"),
  loading: coreMessage("core.job.preparing"),
  processing: coreMessage("core.job.processing"),
  saving: coreMessage("core.job.saving"),
};

export function JobErrorNotice({ job }: { job: Pick<JobView, "error" | "dismissError"> }) {
  const { t, text } = useI18n();
  if (!job.error) return null;
  const { file, message } = job.error;
  return (
    <InlineError
      message={file ? t("core.error.in-file", { file, message: text(message) }) : message}
      onDismiss={job.dismissError}
    />
  );
}

function DownloadLink({ url, name, children, ...props }: {
  url: string;
  name: string;
  children: string;
  "aria-label"?: string;
}) {
  return (
    <Link
      href={url}
      download={name}
      className={({ isFocusVisible }) =>
        cn(
          "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-brand-600 bg-brand-600 px-5 py-2.5 text-base font-semibold text-white shadow-sm",
          "hover:border-brand-700 hover:bg-brand-700",
          isFocusVisible && "ring-2 ring-brand-500 ring-offset-2 outline-none",
        )
      }
      {...props}
    >
      <Download className="size-5 shrink-0" aria-hidden="true" />
      {children}
    </Link>
  );
}

function JobResult({ files, warnings, onReset }: Pick<JobView, "files" | "warnings"> & { onReset: () => void }) {
  const { t, text } = useI18n();
  const titleId = useId();
  const [first] = files;
  const single = files.length === 1;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6"
    >
      <div role="status" aria-live="polite" className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={titleId} className="text-balance text-lg font-bold text-emerald-950">
            {t("core.job.done-title")}
          </h2>
          {single && (
            <p className="mt-1 truncate text-sm text-emerald-900">
              {`${first.name} · ${formatBytes(first.size)}`}
            </p>
          )}
        </div>
      </div>
      {warnings.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 rounded-lg border border-amber-300 bg-amber-50 py-3 pl-8 pr-4 text-sm leading-6 text-amber-950">
          {warnings.map((warning, index) => (
            <li key={index}>{text(warning)}</li>
          ))}
        </ul>
      )}
      {!single && (
        <ul className="mt-4 space-y-2">
          {files.map((file) => (
            <li key={file.url} className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 flex-1 truncate text-sm text-emerald-900">
                {`${file.name} · ${formatBytes(file.size)}`}
              </span>
              <DownloadLink
                url={file.url}
                name={file.name}
                aria-label={t("core.job.download-named", { name: file.name })}
              >
                {t("core.job.download-file")}
              </DownloadLink>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        {single && (
          <DownloadLink url={first.url} name={first.name}>
            {t(first.mimeType === "application/pdf" ? "core.job.download-pdf" : "core.job.download-file")}
          </DownloadLink>
        )}
        <Button onPress={onReset}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t("core.job.another")}
        </Button>
      </div>
    </section>
  );
}

/** Progress while a job runs, then its result. Renders nothing otherwise. */
export function JobStatus({ job, onReset }: { job: JobView; onReset: () => void }) {
  const { t, text } = useI18n();
  if (job.status === "processing") {
    const { progress } = job;
    return (
      <ProcessingProgress
        label={progress ? text(progress.message ?? PHASE_MESSAGES[progress.phase]) : t("core.job.preparing")}
        value={progress ? toPercent(progress) : 0}
        onCancel={job.cancel}
      />
    );
  }
  if (job.status === "done") {
    return <JobResult files={job.files} warnings={job.warnings} onReset={onReset} />;
  }
  return null;
}
