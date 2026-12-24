import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { NumberField } from "../../ui/primitives/NumberField";
import { useFieldChecks } from "../shared/useFieldChecks";
import { MAX_BLANK_PAGES, type OrganizeMessages } from "./operation";

export interface InsertDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  pageCount: number;
  /** Page that the blank pages follow until the user enters another one. */
  suggested: number;
  /** `after` is a page number: 0 is the start. */
  onInsert: (count: number, after: number) => void;
}

function InsertForm({ onOpenChange, pageCount, suggested, onInsert }: InsertDialogProps) {
  const { t } = useI18n<OrganizeMessages>();
  const [count, setCount] = useState(1);
  const [after, setAfter] = useState(suggested);
  const checks = useFieldChecks();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (checks.hasProblem) return;
        onInsert(count, after);
        onOpenChange(false);
      }}
    >
      <NumberField
        label={t("organize.insert-count")}
        value={count}
        min={1}
        max={MAX_BLANK_PAGES}
        allowDecimals={false}
        onChange={setCount}
        onTypedChange={checks.watch("count")}
      />
      <NumberField
        label={t("organize.insert-after")}
        value={after}
        max={pageCount}
        allowDecimals={false}
        onChange={setAfter}
        onTypedChange={checks.watch("after")}
        help={t("organize.insert-help")}
      />
      <Button variant="primary" type="submit" className="min-h-12">
        {t("organize.insert-confirm")}
      </Button>
    </form>
  );
}

export function InsertDialog(props: InsertDialogProps) {
  const { t } = useI18n<OrganizeMessages>();
  return (
    <Dialog title={t("organize.insert-title")} isOpen={props.isOpen} onOpenChange={props.onOpenChange}>
      <InsertForm {...props} />
    </Dialog>
  );
}
