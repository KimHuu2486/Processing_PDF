import { useEffect, useEffectEvent, useState } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { readPageChoice } from "../shared/pageChoice";
import { PageChoiceField } from "../shared/PageChoiceField";
import { oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { canSaveWebp } from "./canSaveWebp";
import { extractImagesOperation } from "./extractImages";
import { pdfToImagesOperation, type PdfToImagesInput, type PdfToImagesMessages } from "./operation";

export const MODES = ["pages", "embedded"] as const;
export const FORMATS = ["jpg", "png", "webp"] as const satisfies readonly PdfToImagesInput["format"][];
const RESOLUTIONS = { screen: 96, standard: 150, print: 300 } as const;
const QUALITIES = { small: 0.7, standard: 0.9, best: 1 } as const;

export interface PdfToImagesSettings {
  mode: (typeof MODES)[number];
  format: PdfToImagesInput["format"];
  resolution: keyof typeof RESOLUTIONS;
  quality: keyof typeof QUALITIES;
  /** As typed. Empty means every page. */
  pages: string;
}

/** Extracting takes the same input and ignores the format. */
export const executions: Record<PdfToImagesSettings["mode"], Execution<PdfToImagesInput>> = {
  pages: { kind: "local", local: pdfToImagesOperation },
  embedded: { kind: "local", local: extractImagesOperation },
};

const keysOf = <K extends string>(choices: Record<K, number>) => Object.keys(choices) as K[];

function Form({ settings, onChange, pageCount, isDisabled }: StepFormProps<PdfToImagesSettings>) {
  const { t } = useI18n<PdfToImagesMessages>();
  const { mode, format, resolution, quality } = settings;
  const [hasWebp, setHasWebp] = useState(true);
  const leaveWebp = useEffectEvent(() => {
    setHasWebp(false);
    if (format === "webp") onChange({ format: "jpg" });
  });
  useEffect(() => {
    let isCurrent = true;
    void canSaveWebp().then((isPossible) => {
      if (isCurrent && !isPossible) leaveWebp();
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const hasQuality = mode === "pages" && format !== "png";
  return (
    <SettingsForm
      more={
        pageCount !== undefined || hasQuality ? (
          <>
            {pageCount !== undefined && (
              <PageChoiceField
                text={settings.pages}
                onChange={(pages) => onChange({ pages })}
                pageCount={pageCount}
                isDisabled={isDisabled}
              />
            )}
            {hasQuality && (
              <Segmented
                label={t("pdf-to-images.quality")}
                value={quality}
                onChange={(next) => onChange({ quality: next })}
                isDisabled={isDisabled}
                options={keysOf(QUALITIES).map((id) => ({ id, label: t(`pdf-to-images.quality.${id}`) }))}
              />
            )}
          </>
        ) : undefined
      }
    >
      <Segmented
        label={t("pdf-to-images.mode")}
        value={mode}
        onChange={(next) => onChange({ mode: next })}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`pdf-to-images.mode.${id}`) }))}
      />
      {mode === "pages" ? (
        <>
          <div className="grid gap-2">
            <Segmented
              label={t("pdf-to-images.format")}
              value={format}
              onChange={(next) => onChange({ format: next })}
              isDisabled={isDisabled}
              options={FORMATS.filter((id) => hasWebp || id !== "webp").map((id) => ({
                id,
                label: t(`pdf-to-images.format.${id}`),
              }))}
            />
            <p role="status" className="text-sm text-text-2">
              {t(`pdf-to-images.help.${format}`)}
            </p>
          </div>
          <Select
            label={t("pdf-to-images.resolution")}
            value={resolution}
            onChange={(next) => onChange({ resolution: next })}
            isDisabled={isDisabled}
            options={keysOf(RESOLUTIONS).map((id) => ({
              id,
              label: t(`pdf-to-images.resolution.${id}`, { dpi: RESOLUTIONS[id] }),
            }))}
          />
        </>
      ) : (
        <p role="status" className="text-sm text-text-2">
          {t("pdf-to-images.help.embedded")}
        </p>
      )}
    </SettingsForm>
  );
}

export default defineStep<PdfToImagesMessages>()({
  tool: "pdf-to-images",
  initial: (): PdfToImagesSettings => ({
    mode: "pages",
    format: "jpg",
    resolution: "standard",
    quality: "standard",
    pages: "",
  }),
  Form,
  execution: ({ mode }) => executions[mode],
  toInput: ({ pages, format, resolution, quality }, file, { isForAnyFile }) => ({
    file: toInputFile(file),
    pages: isForAnyFile ? undefined : readPageChoice(pages, file.pageCount).pages,
    format,
    dpi: RESOLUTIONS[resolution],
    quality: QUALITIES[quality],
  }),
  output: ({ mode, format }) => ({ suffix: "", extension: mode === "pages" ? `.${format}` : ".jpg" }),
  summary: ({ mode, format, resolution }, t) =>
    mode === "embedded"
      ? t("pdf-to-images.mode.embedded")
      : `${t(`pdf-to-images.format.${format}`)}, ${t(`pdf-to-images.resolution.${resolution}`, { dpi: RESOLUTIONS[resolution] })}`,
  isSettings: shape<PdfToImagesSettings>({
    mode: oneOf(MODES),
    format: oneOf(FORMATS),
    resolution: oneOf(keysOf(RESOLUTIONS)),
    quality: oneOf(keysOf(QUALITIES)),
    pages: textUpTo(0),
  }),
});
