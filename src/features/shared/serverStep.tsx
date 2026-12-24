import { useI18n } from "../../platform/i18n";
import type { Catalog } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import type { ServerOperation } from "../../platform/server";
import type { ServerProblem } from "../../platform/serverErrors";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { toInputFile } from "./inputFile";
import { flag, shape } from "./readSettings";
import { openServerSource } from "./serverSource";
import type { ServerToolInput } from "./serverTool";
import type { StepFormProps, ToolStep } from "./step";

export interface ServerSettings {
  /** The one setting that some of these tools have. */
  isOptionOn: boolean;
}

type Key<C extends Catalog> = keyof C & string;

export interface ServerStepOptions<C extends Catalog> {
  tool: string;
  operation: ServerOperation<ServerToolInput>;
  /** The file that the tool opens. */
  input: "pdf" | "damaged-pdf" | "docx" | "xlsx" | "pptx";
  maxPages: number;
  output: { suffix: string; extension: string };
  submit: Key<C>;
  done: Key<C>;
  /** What the result will lack or change. Shown before the upload. */
  limits: readonly Key<C>[];
  /** A setting of the tool, off by default. */
  option?: { name: string; label: Key<C>; help: Key<C> };
  /** Other options that can help after one problem. */
  remedy?: { problem: ServerProblem; label: Key<C>; options: Readonly<Record<string, unknown>> };
}

export type ServerStep<C extends Catalog = Catalog> = ToolStep<ServerSettings, ServerToolInput, C> &
  Omit<ServerStepOptions<C>, "output" | "operation">;

/** A tool that sends a file to the server and gets one back. */
export function defineServerStep<C extends Catalog>() {
  return ({ operation, output, ...options }: ServerStepOptions<C>): ServerStep<C> => {
    const { option, limits, input, maxPages } = options;
    const execution: Execution<ServerToolInput> = { kind: "server", server: operation };

    function Form({ settings, onChange, isDisabled }: StepFormProps<ServerSettings>) {
      const { t } = useI18n<Catalog>();
      return (
        <>
          {option && (
            <Checkbox
              label={t(option.label)}
              help={t(option.help)}
              isSelected={settings.isOptionOn}
              onChange={(isOptionOn) => onChange({ isOptionOn })}
              isDisabled={isDisabled}
            />
          )}
          <section className="grid gap-2">
            <h2 className="font-semibold">{t("core.tool.good-to-know")}</h2>
            <ul className="grid list-disc gap-1 pl-5 text-text-2">
              {limits.map((limit) => (
                <li key={limit}>{t(limit)}</li>
              ))}
            </ul>
          </section>
        </>
      );
    }

    return {
      ...options,
      initial: () => ({ isOptionOn: false }),
      Form,
      execution: () => execution,
      needsServer: () => true,
      open: (file, signal) => openServerSource(file, { maxPages, readsPdf: input === "pdf" }, signal),
      toInput: ({ isOptionOn }, source, { outputName }) => ({
        file: toInputFile(source),
        password: source.password,
        options: option && isOptionOn ? { [option.name]: true } : undefined,
        outputName,
      }),
      output: () => output,
      summary: ({ isOptionOn }, t) => (option && isOptionOn ? t(option.label) : ""),
      isSettings: shape<ServerSettings>({ isOptionOn: flag }),
    };
  };
}
