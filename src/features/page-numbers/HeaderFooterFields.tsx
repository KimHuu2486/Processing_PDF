import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { TextField } from "../../ui/primitives/TextField";
import type { PageNumbersMessages } from "./operation";
import type { Settings } from "./settings";
import { tokenName, TOKENS, type Token } from "./tokens";

const EDGES = ["header", "footer"] as const;
const PLACES = ["left", "center", "right"] as const;

type Field = { edge: "header" | "footer"; place: (typeof PLACES)[number] };

export interface HeaderFooterFieldsProps {
  settings: Settings;
  onChange: (next: Partial<Settings>) => void;
  isDisabled: boolean;
}

export function HeaderFooterFields({ settings, onChange, isDisabled }: HeaderFooterFieldsProps) {
  const { t, locale } = useI18n<PageNumbersMessages>();
  // The buttons add to the field that was used last.
  const [target, setTarget] = useState<Field>({ edge: "footer", place: "center" });
  const nameOf = ({ edge, place }: Field) =>
    t(`page-numbers.position.${edge === "header" ? "top" : "bottom"}-${place}`);
  const change = ({ edge, place }: Field, text: string) =>
    onChange({ [edge]: { ...settings[edge], [place]: text } });

  function insert(token: Token) {
    const text = settings[target.edge][target.place];
    const space = text && !/\s$/.test(text) ? " " : "";
    change(target, `${text}${space}${tokenName(token, locale)}`);
  }

  return (
    <div className="grid min-w-0 gap-4">
      {EDGES.map((edge) => (
        <fieldset key={edge} className="grid min-w-0 gap-2">
          <legend className="mb-2 font-semibold">{t(`page-numbers.${edge}`)}</legend>
          <div className="grid gap-3 @lg:grid-cols-3">
            {PLACES.map((place) => (
              <TextField
                key={place}
                label={nameOf({ edge, place })}
                value={settings[edge][place]}
                onChange={(text) => change({ edge, place }, text)}
                inputProps={{ onFocus: () => setTarget({ edge, place }) }}
                isDisabled={isDisabled}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <div role="group" aria-labelledby="page-numbers-insert" className="grid gap-2">
        <p id="page-numbers-insert" className="text-sm text-text-2">
          {t("page-numbers.insert", { field: nameOf(target) })}
        </p>
        <div className="flex flex-wrap gap-2">
          {TOKENS.map((token) => (
            <Button key={token} onPress={() => insert(token)} isDisabled={isDisabled}>
              {t(`page-numbers.insert.${token}`)}
            </Button>
          ))}
        </div>
      </div>
      <p className="text-sm text-text-2">{t("page-numbers.shrink-help")}</p>
    </div>
  );
}
