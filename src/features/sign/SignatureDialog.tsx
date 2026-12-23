import { Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { useI18n } from "../../platform/i18n";
import { FileButton } from "../../ui/files/FileButton";
import { Button } from "../../ui/primitives/Button";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { Dialog } from "../../ui/primitives/Dialog";
import { IconButton } from "../../ui/primitives/IconButton";
import { Segmented } from "../../ui/primitives/Segmented";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { TextField } from "../../ui/primitives/TextField";
import { BlobImage } from "./BlobImage";
import { DrawingPad, type Stroke } from "./DrawingPad";
import { type Ink, INK_COLORS, type InkColor, renderPicture, renderStrokes, renderTyped, SIGNATURE_FAMILY } from "./ink";
import type { SignMessages } from "./operation";
import { deleteSaved, saveSignature, useSavedSignatures } from "./savedSignatures";

export type SignatureRole = "signature" | "initials";

export interface SignatureDialogProps {
  role: SignatureRole;
  /** Made earlier for this file. */
  made: readonly Ink[];
  onClose: () => void;
  /** One of `made`, or a new one. */
  onInsert: (ink: Ink) => void;
  /** The browser refused to keep the signature. It is placed all the same. */
  onSaveFailed: () => void;
}

const WAYS = ["draw", "type", "image"] as const;
type Way = (typeof WAYS)[number];
const COLORS = ["black", "blue"] as const satisfies readonly InkColor[];

function InkPicture({ ink }: { ink: Ink }) {
  return <BlobImage blob={ink.blob} className="max-h-full max-w-full object-contain" />;
}

/** Tells a task whether it is still the last one that was started. */
function useLatest() {
  const count = useRef(0);
  useEffect(() => () => {
    count.current += 1;
  }, []);
  return () => {
    count.current += 1;
    const own = count.current;
    return () => own === count.current;
  };
}

function InkList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex flex-wrap gap-2">{children}</ul>
    </section>
  );
}

const inkButton =
  "flex h-14 w-32 cursor-pointer items-center justify-center rounded-md border border-control bg-white p-2 hover:border-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Makes a signature or offers an earlier one. Mount it to open it: nothing is kept after closing. */
export function SignatureDialog({ role, made, onClose, onInsert, onSaveFailed }: SignatureDialogProps) {
  const { t } = useI18n<SignMessages>();
  const saved = useSavedSignatures();
  const [way, setWay] = useState<Way>("draw");
  const [color, setColor] = useState<InkColor>("black");
  const [strokes, setStrokes] = useState<readonly Stroke[]>([]);
  const [text, setText] = useState("");
  const [picture, setPicture] = useState<{ file: File; ink: Ink | null } | null>(null);
  const [removesPaper, setRemovesPaper] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [problem, setProblem] = useState<keyof SignMessages | null>(null);
  const [isBusy, setBusy] = useState(false);
  const begin = useLatest();

  const readPicture = async (file: File, removes: boolean) => {
    const isLatest = begin();
    setProblem(null);
    setRemovesPaper(removes);
    try {
      const ink = await renderPicture(file, removes);
      if (!isLatest()) return;
      setPicture({ file, ink });
      if (!ink) setProblem("sign.dialog.empty-image");
    } catch {
      if (!isLatest()) return;
      setPicture(null);
      setProblem("sign.dialog.bad-image");
    }
  };

  const make = (): Promise<Ink | null> | Ink | null => {
    if (way === "draw") return strokes.length > 0 ? renderStrokes(strokes, color) : null;
    if (way === "type") return text.trim() ? renderTyped(text, color) : null;
    return picture?.ink ?? null;
  };

  const insert = async () => {
    if (isBusy) return;
    const isLatest = begin();
    setBusy(true);
    try {
      const ink = await make();
      if (!isLatest()) return;
      if (!ink) {
        setProblem(way === "image" && picture ? "sign.dialog.empty-image" : `sign.dialog.missing-${way}`);
        return;
      }
      onInsert(ink);
      if (isSaving) void saveSignature(ink).then((isKept) => !isKept && onSaveFailed());
    } catch {
      if (isLatest()) setProblem("sign.dialog.failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      isTall
      title={t(`sign.dialog.${role}`)}
      isOpen
      onOpenChange={(isOpen) => !isOpen && onClose()}
      footer={
        <>
          <Button onPress={onClose}>{t("core.ui.cancel")}</Button>
          <Button variant="primary" onPress={() => void insert()} isDisabled={isBusy}>
            {t("sign.dialog.insert")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {made.length > 0 && (
          <InkList title={t("sign.reuse.title")}>
            {made.map((ink, index) => (
              <li key={index}>
                <button type="button" className={inkButton} aria-label={t("sign.reuse.use", { number: index + 1 })} onClick={() => onInsert(ink)}>
                  <InkPicture ink={ink} />
                </button>
              </li>
            ))}
          </InkList>
        )}
        {saved.length > 0 && (
          <InkList title={t("sign.saved.title")}>
            {saved.map((ink, index) => (
              <li key={ink.id} className="flex items-center">
                <button type="button" className={inkButton} aria-label={t("sign.saved.use", { number: index + 1 })} onClick={() => onInsert(ink)}>
                  <InkPicture ink={ink} />
                </button>
                <IconButton label={t("sign.saved.delete", { number: index + 1 })} icon={Trash2} onPress={() => deleteSaved(ink.id)} />
              </li>
            ))}
          </InkList>
        )}
        <Segmented
          label={t("sign.dialog.way")}
          value={way}
          onChange={(next) => {
            setWay(next);
            setProblem(null);
          }}
          options={WAYS.map((id) => ({ id, label: t(`sign.dialog.${id}`) }))}
        />
        {way === "draw" && (
          <div className="grid gap-2">
            <DrawingPad
              strokes={strokes}
              color={color}
              onChange={(next) => {
                setStrokes(next);
                setProblem(null);
              }}
            />
            <p className="text-sm text-text-2">{t("sign.dialog.pad-help")}</p>
            <div className="flex flex-wrap gap-2">
              <Button icon={Undo2} isDisabled={strokes.length === 0} onPress={() => setStrokes(strokes.slice(0, -1))}>
                {t("sign.dialog.undo")}
              </Button>
              <Button isDisabled={strokes.length === 0} onPress={() => setStrokes([])}>
                {t("sign.dialog.clear")}
              </Button>
            </div>
          </div>
        )}
        {way === "type" && (
          <>
            <TextField
              label={t(role === "signature" ? "sign.dialog.name" : "sign.dialog.initials-text")}
              value={text}
              onChange={(next) => {
                setText(next);
                setProblem(null);
              }}
              autoFocus
            />
            <div
              role="img"
              aria-label={t("sign.dialog.preview")}
              className="@container flex h-28 items-center justify-center overflow-hidden rounded-md border border-border bg-white font-semibold"
              style={{ color: INK_COLORS[color], fontFamily: `"${SIGNATURE_FAMILY}", cursive` }}
            >
              {/* On one line, as it is placed: long names get smaller. */}
              <span className="whitespace-pre" style={{ fontSize: `min(2.5rem, ${180 / Math.max(1, text.length)}cqw)` }}>
                {text}
              </span>
            </div>
          </>
        )}
        {way !== "image" && (
          <Segmented
            label={t("sign.color")}
            value={color}
            onChange={setColor}
            options={COLORS.map((id) => ({ id, label: t(`sign.color.${id}`) }))}
          />
        )}
        {way === "image" && (
          <>
            {picture?.ink && (
              <div role="img" aria-label={t("sign.dialog.preview")} className="flex h-40 items-center justify-center rounded-md border border-border bg-white p-3">
                <InkPicture ink={picture.ink} />
              </div>
            )}
            <div className="grid justify-items-start gap-2">
              <FileButton accept={["image/png", "image/jpeg"]} onFiles={([file]) => void readPicture(file, removesPaper)}>
                {t(picture ? "sign.dialog.choose-other" : "sign.dialog.choose-image")}
              </FileButton>
              <p className="text-sm text-text-2">{t("sign.dialog.image-help")}</p>
            </div>
            <Checkbox
              label={t("sign.dialog.remove-paper")}
              isSelected={removesPaper}
              onChange={(removes) => (picture ? void readPicture(picture.file, removes) : setRemovesPaper(removes))}
            />
          </>
        )}
        {problem && <StatusLine tone="error" text={t(problem)} />}
        <Checkbox label={t("sign.dialog.save")} help={t("sign.dialog.save-help")} isSelected={isSaving} onChange={setSaving} />
        <p className="text-sm text-text-2">{t("sign.note")}</p>
      </div>
    </Dialog>
  );
}
