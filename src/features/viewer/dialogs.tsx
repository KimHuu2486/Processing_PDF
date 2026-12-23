import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { buttonStyles } from "../../ui/primitives/buttonStyles";
import { Dialog } from "../../ui/primitives/Dialog";
import { Progress } from "../../ui/primitives/Progress";
import { TextField } from "../../ui/primitives/TextField";
import type { ViewerMessages } from "./messages";
import type { Printing } from "./usePrint";

interface GoToPageProps {
  isOpen: boolean;
  onClose: () => void;
  pageCount: number;
  onPage: (page: number) => void;
}

function GoToPageForm({ onClose, pageCount, onPage }: GoToPageProps) {
  const { t } = useI18n<ViewerMessages>();
  const [text, setText] = useState("");
  const [isWrong, setWrong] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const page = /^\d+$/.test(text.trim()) ? Number(text) : 0;
        if (page < 1 || page > pageCount) return setWrong(true);
        onClose();
        onPage(page);
      }}
    >
      <TextField
        label={t("viewer.goto.label", { count: pageCount })}
        value={text}
        onChange={(value) => {
          setText(value);
          setWrong(false);
        }}
        error={isWrong ? t("viewer.goto.invalid", { count: pageCount }) : undefined}
        inputMode="numeric"
        autoFocus
      />
      <Button variant="primary" type="submit" className="min-h-12">
        {t("viewer.goto.submit")}
      </Button>
    </form>
  );
}

export function GoToPageDialog(props: GoToPageProps) {
  const { t } = useI18n<ViewerMessages>();
  return (
    <Dialog title={t("viewer.goto")} isOpen={props.isOpen} onOpenChange={props.onClose}>
      <GoToPageForm {...props} />
    </Dialog>
  );
}

/** Shows where a link leads before anything opens. */
export function LinkDialog({ address, onClose }: { address: string | null; onClose: () => void }) {
  const { t } = useI18n<ViewerMessages>();
  return (
    <Dialog
      title={t("viewer.link.title")}
      isOpen={address !== null}
      onOpenChange={onClose}
      footer={
        <>
          <Button onPress={onClose}>{t("core.ui.cancel")}</Button>
          <a
            href={address ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className={buttonStyles({ variant: "primary" })}
          >
            {t("viewer.link.open")}
          </a>
        </>
      }
    >
      <p>{t("viewer.link.text")}</p>
      <p className="mt-3 rounded-md bg-sunken p-3 font-medium wrap-anywhere" translate="no">
        {address}
      </p>
    </Dialog>
  );
}

export function PrintDialog({ printing, pageCount }: { printing: Printing; pageCount: number }) {
  const { t } = useI18n<ViewerMessages>();
  const { state } = printing;
  const page = state.kind === "preparing" ? state.page : pageCount;
  return (
    <Dialog
      title={t("viewer.print.title")}
      isOpen={state.kind !== "idle"}
      onOpenChange={printing.cancel}
      footer={
        <Button onPress={printing.cancel}>{t(state.kind === "failed" ? "core.ui.close" : "core.ui.cancel")}</Button>
      }
    >
      {state.kind === "failed" ? (
        <p role="alert">{t("viewer.print.failed")}</p>
      ) : (
        <Progress
          label={t("viewer.print.preparing", { current: page, total: pageCount })}
          value={(100 * (page - 1)) / pageCount}
        />
      )}
    </Dialog>
  );
}

export function ShortcutsDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useI18n<ViewerMessages>();
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  const keys = [
    [t("viewer.keys.find"), `${modifier} + F`],
    [t("viewer.keys.zoom"), `${modifier} + +, ${modifier} + −`],
    [t("viewer.keys.wheel"), t("viewer.keys.wheel-key", { modifier })],
    [t("viewer.keys.width"), `${modifier} + 0`],
    [t("viewer.keys.select"), `${modifier} + A`],
    [t("viewer.keys.print"), `${modifier} + P`],
    [t("viewer.keys.scroll"), "Page Up, Page Down"],
    [t("viewer.keys.ends"), "Home, End"],
  ];
  return (
    <Dialog title={t("viewer.keys")} isOpen={isOpen} onOpenChange={onClose}>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3">
        {keys.map(([name, key]) => (
          <div key={name} className="contents">
            <dt>{name}</dt>
            <dd className="text-right text-text-2">{key}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
