import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { OutputNameField } from "../shared/OutputNameField";
import { PageChoiceField } from "../shared/PageChoiceField";
import { readPageChoice } from "../shared/pageChoice";
import { PageView } from "../shared/PageView";
import { routeOptionOrNone } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePdfFiles } from "../shared/usePdfFiles";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useStepJob } from "../shared/useStepJob";
import type { PageColorsMessages } from "./operation";
import step, { executions, MODES, type Mode, type PageColorsSettings } from "./step";
import tool from "./tool";

/** The blend that the operation writes into the page, in the terms of CSS. */
const overlays: Record<Mode, { backgroundColor: string; mixBlendMode: "color" | "difference" }> = {
  grayscale: { backgroundColor: "rgb(50% 50% 50%)", mixBlendMode: "color" },
  invert: { backgroundColor: "white", mixBlendMode: "difference" },
};

export default function PageColorsTool() {
  const { t } = useI18n<PageColorsMessages>();
  const [settings, setSettings] = useState<PageColorsSettings>(() => ({
    mode: routeOptionOrNone("mode", MODES) ?? "grayscale",
    pages: "",
  }));
  const change = (next: Partial<PageColorsSettings>) => setSettings((current) => ({ ...current, ...next }));
  const [page, setPage] = useState(1);
  const checks = useFieldChecks();
  const files = usePdfFiles(() => setPage(1));
  const { source, pageCount } = files;
  const pages = readPageChoice(pageCount === undefined ? "" : settings.pages, source?.pageCount ?? 0);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", step.output(settings).suffix));
  usePreparedOperations(executions);
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: name.fileName });

  function startOver() {
    files.close();
    change({ pages: "" });
    name.reset();
    work.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t("page-colors.submit")}
          missing={pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() => work.run()}
          doneTitle={t("page-colors.done", { count: pages.count })}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      {source && (
        <>
          <step.Form
            settings={settings}
            onChange={change}
            pageCount={pageCount}
            checks={checks}
            isDisabled={work.isLocked}
          />
          <PageView file={source.file} page={page} onPageChange={setPage}>
            {() =>
              pages.includes(page) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={overlays[settings.mode]}
                />
              )
            }
          </PageView>
          {pageCount !== undefined && (
            <SettingsForm
              more={
                <PageChoiceField
                  text={settings.pages}
                  onChange={(text) => change({ pages: text })}
                  pageCount={pageCount}
                  isDisabled={work.isLocked}
                />
              }
            >
              <OutputNameField name={name} isDisabled={work.isLocked} />
            </SettingsForm>
          )}
        </>
      )}
    </ToolPage>
  );
}
