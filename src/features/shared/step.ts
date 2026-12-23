import type { ComponentType, ReactNode } from "react";

import type { Catalog, Locale, Message, MessageParams } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import type { Reader } from "./readSettings";
import type { FieldChecks } from "./useFieldChecks";
import type { PageSize } from "./usePageSize";
import type { ServerSource } from "./serverSource";

export interface StepFile {
  readonly file: File;
  /** 0 for a file that is not a PDF, or that does not open here. */
  readonly pageCount: number;
  readonly password?: string;
  /** Size of the first page as displayed, when it is known already. */
  readonly firstPage?: PageSize;
}

export interface StepContext {
  readonly outputName: string;
  /** Leaves out settings that name pages, because they were not made for this file. */
  readonly isForAnyFile: boolean;
  /** What the user typed for `secret`, for this run only. */
  readonly secret?: string;
  /** How dates are written. */
  readonly locale: Locale;
}

export interface StepFormProps<S> {
  settings: S;
  onChange: (next: Partial<S>) => void;
  /** Undefined when the settings are for several files, or for files that are not known yet. */
  pageCount: number | undefined;
  checks: FieldChecks;
  isDisabled: boolean;
  /** Shown after the setting that decides what is previewed. */
  preview?: ReactNode;
}

/** `t` of a tool, which accepts the keys of its own catalog. */
export type Say<C extends Catalog> = (key: keyof C & string, params?: MessageParams) => string;

/**
 * What a tool does to one file, apart from its screen. The tool, a run over several files and a
 * workflow all use it, so there is one settings form and one way from the settings to the operation.
 */
export interface ToolStep<S, I = never, C extends Catalog = Catalog> {
  /** The id of the tool. */
  readonly tool: string;
  /** What the form shows first. `t` gives texts that the user can change. */
  readonly initial: (t: Say<C>, locale: Locale) => S;
  readonly Form: ComponentType<StepFormProps<S>>;
  /** Stable for equal settings. Some steps choose by the kind of the file. */
  readonly execution: (settings: S, file?: File) => Execution<I>;
  readonly toInput: (settings: S, file: StepFile, context: StepContext) => I | Promise<I>;
  /** The step uploads the file with these settings. */
  readonly needsServer?: (settings: S) => boolean;
  /** Checks a file for this step. Left out for a step that takes any PDF that opens here. */
  readonly open?: (file: File, signal?: AbortSignal) => Promise<ServerSource>;
  /** Makes one result of all files, in their order. Such a step cannot take files one by one. */
  readonly combine?: (settings: S, files: readonly StepFile[], context: StepContext) => I | Promise<I>;
  /** What the operation adds to the name, and the type of its result. */
  readonly output: (settings: S) => { readonly suffix: string; readonly extension: string };
  /**
   * Where a workflow can have this step, because of the passwords of its files. Tools other than the
   * one that removes a password cannot open a file that has one.
   */
  readonly place?: "first" | "last";
  /** A new password that a workflow asks for before each run. It is never part of the settings. */
  readonly secret?: {
    readonly label: keyof C & string;
    readonly help: keyof C & string;
    /** Why it cannot be used. */
    readonly problem: (secret: string) => Message | null;
  };
  /** What is missing or does not fit together, apart from fields that hold unusable text. */
  readonly problem?: (settings: S, t: Say<C>) => string | undefined;
  /** The settings in a few words, for the list of steps. */
  readonly summary: (settings: S, t: Say<C>, locale: Locale) => string;
  /** Accepts settings that were saved or imported, and nothing else. */
  readonly isSettings: Reader<S>;
}

/** Helps TypeScript to find the types of a step. */
export function defineStep<C extends Catalog>() {
  return <S, I>(step: ToolStep<S, I, C>): ToolStep<S, I, C> => step;
}

