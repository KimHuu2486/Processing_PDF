import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PageChoiceField } from "../shared/PageChoiceField";
import { PagePreview } from "../shared/PagePreview";
import { routeOption } from "../shared/routeOption";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { usePageChoice } from "../shared/usePageChoice";
import { usePdfSource } from "../shared/usePdfSource";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useToolJob } from "../shared/useToolJob";
import {
  grayscaleOperation,
  invertOperation,
  type PageColorsInput,
  type PageColorsMessages,
} from "./operation";
import tool from "./tool";

const MODES = ["grayscale", "invert"] as const;
type Mode = (typeof MODES)[number];

const executions: Record<Mode, Execution<PageColorsInput>> = {
  grayscale: { kind: "local", local: grayscaleOperation },
  invert: { kind: "local", local: invertOperation },
};
/** The blend that the operation writes into the page, in the terms of CSS. */
const overlays: Record<Mode, { backgroundColor: string; mixBlendMode: "color" | "difference" }> = {
  grayscale: { backgroundColor: "rgb(50% 50% 50%)", mixBlendMode: "color" },
  invert: { backgroundColor: "white", mixBlendMode: "difference" },
};

export default function PageColorsTool() {
  const { t } = useI18n<PageColorsMessages>();
  const [mode, setMode] = useState<Mode>(() => routeOption("mode", MODES) ?? "grayscale");
  const [page, setPage] = useState(1);
  const { source, admission, close } = usePdfSource(() => setPage(1));
  const pageCount = source?.pageCount ?? 0;
  const pages = usePageChoice(pageCount);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", mode === "invert" ? "_inverted" : "_gray"));
  usePreparedOperations(executions);
  const job = useToolJob(executions[mode], { changes: [source, mode, pages.text, name.fileName] });
  const isLocked = job.isProcessing;

  function startOver() {
    close();
    pages.reset();
    name.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("page-colors.submit")}
          missing={pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() =>
            source && job.run({ file: toInputFile(source), pages: pages.pages, outputName: name.fileName })
          }
          doneTitle={t("page-colors.done", { count: pages.count })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          <div className="grid gap-2">
            <Segmented
              label={t("page-colors.mode")}
              value={mode}
              onChange={setMode}
              isDisabled={isLocked}
              options={MODES.map((id) => ({ id, label: t(`page-colors.mode.${id}`) }))}
            />
            <p role="status" className="text-sm text-text-2">
              {t(`page-colors.${mode}-notice`)}
            </p>
          </div>
          <PagePreview file={source.file} page={page} onPageChange={setPage}>
            {() =>
              pages.includes(page) && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={overlays[mode]} />
              )
            }
          </PagePreview>
          <SettingsForm more={<PageChoiceField choice={pages} pageCount={pageCount} isDisabled={isLocked} />}>
            <OutputNameField name={name} isDisabled={isLocked} />
          </SettingsForm>
        </>
      )}
    </ToolPage>
  );
}
