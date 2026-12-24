import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { IconButton } from "../../ui/primitives/IconButton";
import { TextField, type TextFieldProps } from "../../ui/primitives/TextField";

export type PasswordFieldProps = Pick<TextFieldProps, "label" | "value" | "onChange" | "help" | "error" | "isDisabled" | "autoFocus" | "onBlur" | "inputRef">;

/** A password that the user can look at. Keep its value in the state of the screen only. */
export function PasswordField(props: PasswordFieldProps) {
  const { t } = useI18n();
  const [isShown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={isShown ? "text" : "password"}
      // Browsers ignore "off" for passwords and would fill in one that belongs to this site.
      autoComplete="new-password"
      inputProps={{ autoCapitalize: "none" }}
      frame={(input) => (
        <span className="flex min-w-0 items-center gap-2">
          {input}
          <IconButton
            label={t(isShown ? "core.password.hide" : "core.password.show", { field: props.label })}
            icon={isShown ? EyeOff : Eye}
            isDisabled={props.isDisabled}
            onPress={() => setShown(!isShown)}
          />
        </span>
      )}
    />
  );
}
