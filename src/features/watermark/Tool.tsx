import { useState } from "react";

import { rgbFromHex } from "../../pdf/color";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { ColorField } from "../../ui/primitives/ColorField";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { PagesField } from "../shared/PagesField";
import { readPages } from "../shared/readPages";
import { routeOption } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePageFont } from "../shared/usePageFont";
import type { PageSize } from "../shared/usePageSize";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { ImageField } from "./ImageField";
import { BackgroundPreview, MarkPreview } from "./MarkPreview";
import {
  MARK_POSITIONS,
  pageBackgroundOperation,
  watermarkOperation,
  type PageBackgroundInput,
  type WatermarkInput,
  type WatermarkMessages,
} from "./operation";
import { defaults, type Mode, placementOf, type Settings } from "./settings";
import tool from "./tool";
import { useMarkImage } from "./useMarkImage";

const executions: Record<Mode, Execution<WatermarkInput | PageBackgroundInput>> = {
  watermark: { kind: "local", local: watermarkOperation },
  background: { kind: "local", local: pageBackgroundOperation },
};
const MODES = ["watermark", "background"] as const;
const POSITIONS = [...MARK_POSITIONS, "tile"] as const;

export default function WatermarkTool() {
  const { t } = useI18n<WatermarkMessages>();
  const [settings, setSettings] = useState(() =>
    defaults(routeOption("mode", MODES), t("watermark.default-text")),
  );
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const widthOf = usePageFont();
  const logo = useMarkImage();
  const picture = useMarkImage();
  const { source, admission, close } = usePdfSource(() => {
    setPreviewPage(1);
    setSettings((current) => ({ ...current, pages: "" }));
  });
  const { mode, kind, backgroundKind, position, layer } = settings;
  const isMark = mode === "watermark";
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", isMark ? "_watermarked" : "_background"));
  const job = useToolJob(executions[mode], {
    changes: [source, settings, logo.image, picture.image, name.fileName],
  });
  const isLocked = job.isProcessing;
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = readPages(settings.pages, pageCount);
  const isChanged = pageIndices === undefined || pageIndices?.includes(previewPage - 1) === true;
  const change = (next: Partial<Settings>) => setSettings({ ...settings, ...next });

  function missing() {
    if (pageIndices === null || checks.hasProblem) return t("core.tool.check-fields");
    if (isMark && kind === "text" && !settings.text.trim()) return t("watermark.error.empty-text");
    if (isMark ? kind === "image" && !logo.image : backgroundKind === "image" && !picture.image) {
      return t("watermark.missing-image");
    }
    return undefined;
  }

  function run() {
    if (!source || pageIndices === null) return;
    const common = { file: toInputFile(source), pageIndices, outputName: name.fileName };
    if (isMark) {
      job.run({
        ...common,
        mark:
          kind === "image"
            ? { kind, image: toInputFile(logo.image!), width: settings.imageWidth / 100 }
            : { kind, text: settings.text, fontSize: settings.fontSize, color: rgbFromHex(settings.color) },
        placement: placementOf(settings),
        rotation: settings.angles[kind],
        opacity: settings.opacity / 100,
        layer,
      });
    } else {
      job.run({
        ...common,
        background:
          backgroundKind === "image"
            ? { kind: backgroundKind, image: toInputFile(picture.image!), fit: settings.fit }
            : { kind: backgroundKind, color: rgbFromHex(settings.backgroundColor) },
        opacity: settings.backgroundOpacity / 100,
      });
    }
  }

  function startOver() {
    close();
    checks.reset();
    name.reset();
    job.reset();
  }

  function draw(page: PageSize) {
    if (!isChanged) return null;
    if (!isMark) {
      if (backgroundKind === "image" && !picture.image) return null;
      return (
        <BackgroundPreview
          page={page}
          background={
            backgroundKind === "image"
              ? { kind: backgroundKind, image: picture.image!, fit: settings.fit }
              : { kind: backgroundKind, color: settings.backgroundColor }
          }
          opacity={settings.backgroundOpacity / 100}
        />
      );
    }
    if (kind === "image" ? !logo.image : !settings.text.trim()) return null;
    return (
      <MarkPreview
        page={page}
        mark={
          kind === "image"
            ? { kind, image: logo.image!, width: settings.imageWidth / 100 }
            : { kind, text: settings.text, fontSize: settings.fontSize, color: settings.color }
        }
        placement={placementOf(settings)}
        rotation={settings.angles[kind]}
        opacity={settings.opacity / 100}
        widthOf={widthOf}
      />
    );
  }

  const number = (
    label: string,
    field: string,
    value: number,
    [min, max]: readonly [number, number],
    onChange: (value: number) => void,
    help?: string,
  ) => (
    <NumberField
      key={field}
      label={label}
      value={value}
      min={min}
      max={max}
      help={help}
      isDisabled={isLocked}
      onChange={onChange}
      onTypedChange={checks.watch(field)}
    />
  );
  // A field that is hidden must not keep the tool from running.
  const switchTo = (next: Partial<Settings>) => {
    checks.reset();
    change(next);
  };
  const isUnder = !isMark || layer === "under";
  const pages = pageCount > 1 && (
    <PagesField
      value={settings.pages}
      onChange={(text) => change({ pages: text })}
      pageCount={pageCount}
      isDisabled={isLocked}
    />
  );

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={isMark ? t("watermark.submit") : t("watermark.submit-background")}
          missing={missing()}
          onRun={run}
          doneTitle={t(isMark ? "watermark.done" : "watermark.background-done", {
            count: pageIndices?.length ?? pageCount,
          })}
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
          <Segmented
            label={t("watermark.mode")}
            value={mode}
            onChange={(next) => switchTo({ mode: next })}
            isDisabled={isLocked}
            options={MODES.map((id) => ({ id, label: t(`watermark.mode.${id}`) }))}
          />
          <PagePreview
            file={source.file}
            page={previewPage}
            pageCount={pageCount}
            onPageChange={setPreviewPage}
            help={isChanged ? undefined : t("core.preview.unchanged")}
            over={isUnder ? undefined : draw}
            under={isUnder ? draw : undefined}
          />
          {isMark ? (
            <SettingsForm
              key="watermark"
              more={
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    {number(
                      t("watermark.angle"),
                      "angle",
                      settings.angles[kind],
                      [0, 360],
                      (angle) => change({ angles: { ...settings.angles, [kind]: angle } }),
                      t("watermark.angle-help"),
                    )}
                    {position === "tile"
                      ? number(t("watermark.gap"), "gap", settings.gapMm, [0, 300], (gapMm) => change({ gapMm }))
                      : position !== "center" &&
                        number(t("watermark.margin"), "margin", settings.marginMm, [0, 300], (marginMm) =>
                          change({ marginMm }),
                        )}
                  </div>
                  <div className="grid gap-2">
                    <Segmented
                      label={t("watermark.layer")}
                      value={layer}
                      onChange={(next) => change({ layer: next })}
                      isDisabled={isLocked}
                      options={(["over", "under"] as const).map((id) => ({ id, label: t(`watermark.layer.${id}`) }))}
                    />
                    {layer === "under" && <p className="text-sm text-text-2">{t("watermark.under-help")}</p>}
                  </div>
                  {pages}
                </>
              }
            >
              <Segmented
                label={t("watermark.kind")}
                value={kind}
                onChange={(next) => switchTo({ kind: next })}
                isDisabled={isLocked}
                options={(["text", "image"] as const).map((id) => ({ id, label: t(`watermark.kind.${id}`) }))}
              />
              {kind === "text" ? (
                <>
                  <TextField
                    label={t("watermark.text")}
                    value={settings.text}
                    onChange={(text) => change({ text })}
                    isDisabled={isLocked}
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    <ColorField
                      label={t("watermark.color")}
                      value={settings.color}
                      onChange={(color) => change({ color })}
                      isDisabled={isLocked}
                    />
                    {number(t("watermark.font-size"), "fontSize", settings.fontSize, [4, 400], (fontSize) =>
                      change({ fontSize }),
                    )}
                  </div>
                </>
              ) : (
                <ImageField chosen={logo} isDisabled={isLocked} />
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <Select
                  label={t("watermark.position")}
                  value={position}
                  onChange={(next) => switchTo({ position: next })}
                  isDisabled={isLocked}
                  options={POSITIONS.map((id) => ({ id, label: t(`watermark.position.${id}`) }))}
                />
                {number(t("watermark.opacity"), "opacity", settings.opacity, [1, 100], (opacity) => change({ opacity }))}
                {kind === "image" &&
                  number(t("watermark.width"), "imageWidth", settings.imageWidth, [1, 100], (imageWidth) =>
                    change({ imageWidth }),
                  )}
              </div>
            </SettingsForm>
          ) : (
            <SettingsForm key="background" more={pages || undefined}>
              <Segmented
                label={t("watermark.background-kind")}
                value={backgroundKind}
                onChange={(next) => switchTo({ backgroundKind: next })}
                isDisabled={isLocked}
                options={(["color", "image"] as const).map((id) => ({ id, label: t(`watermark.background-kind.${id}`) }))}
              />
              {backgroundKind === "image" && <ImageField chosen={picture} isDisabled={isLocked} />}
              <div className="grid gap-4 md:grid-cols-2">
                {backgroundKind === "color" ? (
                  <ColorField
                    label={t("watermark.color")}
                    value={settings.backgroundColor}
                    onChange={(backgroundColor) => change({ backgroundColor })}
                    isDisabled={isLocked}
                  />
                ) : (
                  <Select
                    label={t("watermark.fit")}
                    value={settings.fit}
                    onChange={(fit) => change({ fit })}
                    isDisabled={isLocked}
                    options={(["cover", "contain", "stretch"] as const).map((id) => ({
                      id,
                      label: t(`watermark.fit.${id}`),
                    }))}
                  />
                )}
                {number(t("watermark.opacity"), "opacity", settings.backgroundOpacity, [1, 100], (backgroundOpacity) =>
                  change({ backgroundOpacity }),
                )}
              </div>
              <p className="text-sm text-text-2">{t("watermark.under-help")}</p>
            </SettingsForm>
          )}
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
