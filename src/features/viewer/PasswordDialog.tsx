import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { TextField } from "../../ui/primitives/TextField";
import type { ViewerMessages } from "./messages";
import type { Question } from "./usePasswordQuestion";

/** The typed password lives only in this form, which goes away with the answer. */
function PasswordForm({ question: { name, isRetry, answer } }: { question: Question }) {
  const { t } = useI18n<ViewerMessages>();
  const [password, setPassword] = useState("");
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (password) answer(password);
      }}
    >
      <p className="wrap-anywhere">{t("viewer.password.text", { name })}</p>
      <TextField
        label={t("viewer.password.label")}
        type="password"
        value={password}
        onChange={setPassword}
        error={isRetry && !password ? t("core.error.password-wrong") : undefined}
        autoFocus
      />
      <Button variant="primary" type="submit" className="min-h-12">
        {t("viewer.password.open")}
      </Button>
    </form>
  );
}

export function PasswordDialog({ question }: { question: Question | null }) {
  const { t } = useI18n<ViewerMessages>();
  return (
    <Dialog
      title={t("viewer.password.title")}
      isOpen={question !== null}
      onOpenChange={(isOpen) => !isOpen && question?.answer(null)}
    >
      {question && <PasswordForm question={question} />}
    </Dialog>
  );
}
