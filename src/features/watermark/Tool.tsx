import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { readPages } from "../shared/readPages";
import { routeOption } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePageFont } from "../shared/usePageFont";
import type { PageSize } from "../shared/usePageSize";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import { BackgroundPreview, MarkPreview } from "./MarkPreview";
import type { WatermarkMessages } from "./operation";
import { placementOf, type Settings } from "./settings";
import step, { MODES, WatermarkForm } from "./step";
import tool from "./tool";
import { useMarkImage } from "./useMarkImage";

export default function WatermarkTool() {
  const { t, locale } = useI18n<WatermarkMessages>();
  const [chosen, setChosen] = useState<Settings>(() => ({
    ...step.initial(t, locale),
    mode: routeOption("mode", MODES),
  }));
  const change = (next: Partial<Settings>) => setChosen((current) => ({ ...current, ...next }));
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const widthOf = usePageFont();
  const images = { logo: useMarkImage(), picture: useMarkImage() };
  const logo = images.logo.image;
  const picture = images.picture.image;
  const settings = useMemo(() => ({ ...chosen, logo, picture }), [chosen, logo, picture]);
  const files = usePdfFiles(() => {
    setPreviewPage(1);
    change({ pages: "" });
  });
  const { source, isSeveral } = files;
  const { mode, kind, backgroundKind } = settings;
  const isMark = mode === "watermark";
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", step.output(settings).suffix));
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: name.fileName });
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = isSeveral ? undefined : readPages(settings.pages, pageCount);
  const isChanged = pageIndices === undefined || pageIndices?.includes(previewPage - 1) === true;
  const isUnder = !isMark || settings.layer === "under";

  function startOver() {
    files.close();
    checks.reset();
    name.reset();
    work.reset();
  }

  function draw(page: PageSize) {
    if (!isChanged) return null;
    if (!isMark) {
      if (backgroundKind === "image" && !picture) return null;
      return (
        <BackgroundPreview
          page={page}
          background={
            backgroundKind === "image"
              ? { kind: backgroundKind, image: picture!, fit: settings.fit }
              : { kind: backgroundKind, color: settings.backgroundColor }
          }
          opacity={settings.backgroundOpacity / 100}
        />
      );
    }
    if (kind === "image" ? !logo : !settings.text.trim()) return null;
    return (
      <MarkPreview
        page={page}
        mark={
          kind === "image"
            ? { kind, image: logo!, width: settings.imageWidth / 100 }
            : { kind, text: settings.text, fontSize: settings.fontSize, color: settings.color }
        }
        placement={placementOf(settings)}
        rotation={settings.angles[kind]}
        opacity={settings.opacity / 100}
        widthOf={widthOf}
      />
    );
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={isMark ? t("watermark.submit") : t("watermark.submit-background")}
          missing={
            pageIndices === null || checks.hasProblem ? t("core.tool.check-fields") : step.problem?.(settings, t)
          }
          onRun={() => work.run()}
          doneTitle={t(isMark ? "watermark.done" : "watermark.background-done", {
            count: pageIndices?.length ?? pageCount,
          })}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      {source && (
        <>
          <WatermarkForm
            settings={settings}
            onChange={change}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
            images={images}
            preview={
              <PagePreview
                file={source.file}
                page={previewPage}
                pageCount={pageCount}
                onPageChange={setPreviewPage}
                help={isChanged ? undefined : t("core.preview.unchanged")}
                over={isUnder ? undefined : draw}
                under={isUnder ? draw : undefined}
              />
            }
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
