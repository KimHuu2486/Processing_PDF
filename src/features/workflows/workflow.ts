import type { Locale } from "../../platform/messages";
import { allTools, type RegisteredTool } from "../../platform/registry";
import { matchesType } from "../../ui/files/fileRules";
import type { Say } from "../shared/step";
import { type AnyStep, steps } from "../shared/steps";
import type { Catalog } from "../../platform/messages";

export interface WorkflowStep {
  /** For this visit only; it is not saved. */
  readonly id: string;
  readonly tool: string;
  readonly settings: object;
}

export interface Workflow {
  /** Null until it is saved. */
  readonly id: string | null;
  readonly name: string;
  readonly steps: readonly WorkflowStep[];
}

export const MAX_STEPS = 20;
export const MAX_NAME = 80;
export const EMPTY: Workflow = { id: null, name: "", steps: [] };

const manifests = new Map(allTools.map((tool) => [tool.id, tool]));

/** Only for tools that have a step, which reading and adding make sure of. */
export const stepOf = (tool: string): AnyStep => steps.get(tool)!;
export const toolOf = (tool: string): RegisteredTool => manifests.get(tool)!;

export function newStep(tool: string, t: Say<Catalog>, locale: Locale): WorkflowStep {
  return { id: crypto.randomUUID(), tool, settings: stepOf(tool).initial(t, locale) };
}

export const extensionAfter = ({ tool, settings }: WorkflowStep): string => stepOf(tool).output(settings).extension;

export const takes = (tool: string, extension: string): boolean =>
  matchesType(`x${extension}`, "", toolOf(tool).accept);

export const uploads = ({ tool, settings }: WorkflowStep): boolean =>
  stepOf(tool).needsServer?.(settings) ?? false;

/** The files are joined at some point, so they run together. */
export const joinsFiles = (list: readonly WorkflowStep[]): boolean =>
  list.some(({ tool }) => stepOf(tool).combine !== undefined);

/** Ids of the tools that can follow these steps, in the order of the homepage. */
export function nextTools(list: readonly WorkflowStep[], available: readonly RegisteredTool[]): RegisteredTool[] {
  const last = list.at(-1);
  if (last && stepOf(last.tool).place === "last") return [];
  return available.filter(
    ({ id }) => steps.has(id) && (!last || (takes(id, extensionAfter(last)) && stepOf(id).place !== "first")),
  );
}

/** The first step whose tool does not take what the step before it makes. */
export const isBroken = (list: readonly WorkflowStep[], index: number): boolean =>
  index > 0 && !takes(list[index].tool, extensionAfter(list[index - 1]));

/** Where a step has to be instead, because of the passwords of its files. */
export function misplaced(list: readonly WorkflowStep[], index: number): "first" | "last" | undefined {
  const { place } = stepOf(list[index].tool);
  const isThere = place === "first" ? index === 0 : index === list.length - 1;
  return place && !isThere ? place : undefined;
}
