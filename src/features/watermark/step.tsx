import { rgbFromHex } from "../../pdf/color";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { ColorField } from "../../ui/primitives/ColorField";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "../shared/inputFile";
import { PagesField } from "../shared/PagesField";
import { readPages } from "../shared/readPages";
import { hexColor, numberIn, oneOf, type Reader, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { ImageField } from "./ImageField";
import {
  MARK_POSITIONS,
  pageBackgroundOperation,
  watermarkOperation,
  type PageBackgroundInput,
  type WatermarkInput,
  type WatermarkMessages,
} from "./operation";
import { defaults, type Mode, placementOf, type Settings } from "./settings";
import type { ChosenImage } from "./useMarkImage";

export const MODES = ["watermark", "background"] as const;
const KINDS = ["text", "image"] as const;
const BACKGROUND_KINDS = ["color", "image"] as const;
const POSITIONS = [...MARK_POSITIONS, "tile"] as const;
const LAYERS = ["over", "under"] as const;
const FITS = ["cover", "contain", "stretch"] as const;

const executions: Record<Mode, Execution<WatermarkInput | PageBackgroundInput>> = {
  watermark: { kind: "local", local: watermarkOperation },
  background: { kind: "local", local: pageBackgroundOperation },
};

export interface WatermarkFormProps extends StepFormProps<Settings> {
  /** Left out where the settings are saved, because an image cannot be saved with them. */
  images?: { logo: ChosenImage; picture: ChosenImage };
}

export function WatermarkForm({
  settings,
  onChange,
  pageCount = 1,
  checks,
  isDisabled,
  preview,
  images,
}: WatermarkFormProps) {
  const { t } = useI18n<WatermarkMessages>();
  const { mode, kind, backgroundKind, position, layer } = settings;
  const isMark = mode === "watermark";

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
      isDisabled={isDisabled}
      onChange={onChange}
      onTypedChange={checks.watch(field)}
    />
  );
  // A field that is hidden must not keep the tool from running.
  const switchTo = (next: Partial<Settings>) => {
    checks.reset();
    onChange(next);
  };
  const pages = pageCount > 1 && (
    <PagesField
      value={settings.pages}
      onChange={(text) => onChange({ pages: text })}
      pageCount={pageCount}
      isDisabled={isDisabled}
    />
  );

  return (
    <>
      <Segmented
        label={t("watermark.mode")}
        value={mode}
        onChange={(next) => switchTo({ mode: next })}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`watermark.mode.${id}`) }))}
      />
      {preview}
        {isMark ? (
          <SettingsForm
            key="watermark"
            more={
              <>
                <div className="grid gap-4 @lg:grid-cols-2">
                  {number(
                    t("watermark.angle"),
                    "angle",
                    settings.angles[kind],
                    [0, 360],
                    (angle) => onChange({ angles: { ...settings.angles, [kind]: angle } }),
                    t("watermark.angle-help"),
                  )}
                  {position === "tile"
                    ? number(t("watermark.gap"), "gap", settings.gapMm, [0, 300], (gapMm) => onChange({ gapMm }))
                    : position !== "center" &&
                      number(t("watermark.margin"), "margin", settings.marginMm, [0, 300], (marginMm) =>
                        onChange({ marginMm }),
                      )}
                </div>
                <div className="grid gap-2">
                  <Segmented
                    label={t("watermark.layer")}
                    value={layer}
                    onChange={(next) => onChange({ layer: next })}
                    isDisabled={isDisabled}
                    options={LAYERS.map((id) => ({ id, label: t(`watermark.layer.${id}`) }))}
                  />
                  {layer === "under" && <p className="text-sm text-text-2">{t("watermark.under-help")}</p>}
                </div>
                {pages}
              </>
            }
          >
            {images && (<Segmented
              label={t("watermark.kind")}
              value={kind}
              onChange={(next) => switchTo({ kind: next })}
              isDisabled={isDisabled}
              options={KINDS.map((id) => ({ id, label: t(`watermark.kind.${id}`) }))}
            />)}
            {kind === "text" ? (
              <>
                <TextField
                  label={t("watermark.text")}
                  value={settings.text}
                  onChange={(text) => onChange({ text })}
                  isDisabled={isDisabled}
                />
                <div className="grid gap-4 @lg:grid-cols-2">
                  <ColorField
                    label={t("watermark.color")}
                    value={settings.color}
                    onChange={(color) => onChange({ color })}
                    isDisabled={isDisabled}
                  />
                  {number(t("watermark.font-size"), "fontSize", settings.fontSize, [4, 400], (fontSize) =>
                    onChange({ fontSize }),
                  )}
                </div>
              </>
            ) : (
              images && <ImageField chosen={images.logo} isDisabled={isDisabled} />
            )}
            <div className="grid gap-4 @lg:grid-cols-2">
              <Select
                label={t("watermark.position")}
                value={position}
                onChange={(next) => switchTo({ position: next })}
                isDisabled={isDisabled}
                options={POSITIONS.map((id) => ({ id, label: t(`watermark.position.${id}`) }))}
              />
              {number(t("watermark.opacity"), "opacity", settings.opacity, [1, 100], (opacity) => onChange({ opacity }))}
              {kind === "image" &&
                number(t("watermark.width"), "imageWidth", settings.imageWidth, [1, 100], (imageWidth) =>
                  onChange({ imageWidth }),
                )}
            </div>
          </SettingsForm>
        ) : (
          <SettingsForm key="background" more={pages || undefined}>
            {images && (<Segmented
              label={t("watermark.background-kind")}
              value={backgroundKind}
              onChange={(next) => switchTo({ backgroundKind: next })}
              isDisabled={isDisabled}
              options={BACKGROUND_KINDS.map((id) => ({ id, label: t(`watermark.background-kind.${id}`) }))}
            />)}
            {images && backgroundKind === "image" && <ImageField chosen={images.picture} isDisabled={isDisabled} />}
            <div className="grid gap-4 @lg:grid-cols-2">
              {backgroundKind === "color" ? (
                <ColorField
                  label={t("watermark.color")}
                  value={settings.backgroundColor}
                  onChange={(backgroundColor) => onChange({ backgroundColor })}
                  isDisabled={isDisabled}
                />
              ) : (
                <Select
                  label={t("watermark.fit")}
                  value={settings.fit}
                  onChange={(fit) => onChange({ fit })}
                  isDisabled={isDisabled}
                  options={FITS.map((id) => ({
                    id,
                    label: t(`watermark.fit.${id}`),
                  }))}
                />
              )}
              {number(t("watermark.opacity"), "opacity", settings.backgroundOpacity, [1, 100], (backgroundOpacity) =>
                onChange({ backgroundOpacity }),
              )}
            </div>
            <p className="text-sm text-text-2">{t("watermark.under-help")}</p>
          </SettingsForm>
        )}
    </>
  );
}

const none: Reader<null> = (value) => value === null;
const angle = numberIn(0, 360);
const percent = numberIn(1, 100);
const distance = numberIn(0, 300);

export default defineStep<WatermarkMessages>()({
  tool: "watermark",
  initial: (t) => defaults("watermark", t("watermark.default-text")),
  Form: WatermarkForm,
  execution: ({ mode }) => executions[mode],
  toInput: (settings, file, { outputName, isForAnyFile }) => {
    const { mode, kind, backgroundKind } = settings;
    const common = {
      file: toInputFile(file),
      pageIndices: isForAnyFile ? undefined : (readPages(settings.pages, file.pageCount) ?? undefined),
      outputName,
    };
    if (mode === "background") {
      return {
        ...common,
        background:
          backgroundKind === "image"
            ? { kind: backgroundKind, image: toInputFile(settings.picture!), fit: settings.fit }
            : { kind: backgroundKind, color: rgbFromHex(settings.backgroundColor) },
        opacity: settings.backgroundOpacity / 100,
      };
    }
    return {
      ...common,
      mark:
        kind === "image"
          ? { kind, image: toInputFile(settings.logo!), width: settings.imageWidth / 100 }
          : { kind, text: settings.text, fontSize: settings.fontSize, color: rgbFromHex(settings.color) },
      placement: placementOf(settings),
      rotation: settings.angles[kind],
      opacity: settings.opacity / 100,
      layer: settings.layer,
    };
  },
  output: ({ mode }) => ({ suffix: mode === "watermark" ? "_watermarked" : "_background", extension: ".pdf" }),
  problem: ({ mode, kind, text, logo, backgroundKind, picture }, t) => {
    const isMark = mode === "watermark";
    if (isMark && kind === "text" && !text.trim()) return t("watermark.error.empty-text");
    if (isMark ? kind === "image" && !logo : backgroundKind === "image" && !picture) {
      return t("watermark.missing-image");
    }
    return undefined;
  },
  summary: ({ mode, text, position, backgroundColor }, t) =>
    mode === "watermark"
      ? `${text.trim()}, ${t(`watermark.position.${position}`)}`
      : `${t("watermark.mode.background")}: ${backgroundColor}`,
  isSettings: shape<Settings>({
    mode: oneOf(MODES),
    kind: oneOf(["text"]),
    text: textUpTo(1000),
    color: hexColor,
    fontSize: numberIn(4, 400),
    imageWidth: percent,
    position: oneOf(POSITIONS),
    angles: shape({ text: angle, image: angle }),
    opacity: percent,
    marginMm: distance,
    gapMm: distance,
    layer: oneOf(LAYERS),
    backgroundKind: oneOf(["color"]),
    backgroundColor: hexColor,
    backgroundOpacity: percent,
    fit: oneOf(FITS),
    pages: textUpTo(0),
    logo: none,
    picture: none,
  }),
});
