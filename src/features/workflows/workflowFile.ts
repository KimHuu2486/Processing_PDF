import { textUpTo } from "../shared/readSettings";
import { steps } from "../shared/steps";
import { MAX_NAME, MAX_STEPS, type Workflow, type WorkflowStep } from "./workflow";

/**
 * Raise it when the settings of a step change their shape, and teach `readWorkflow` the old one.
 * A file of a later version is refused instead of being read wrongly.
 */
const VERSION = 1;
const FORMAT = "pdf-tools-workflows";
export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_WORKFLOWS = 100;

export type FileProblem = "not-workflows" | "newer" | "damaged" | "too-large";

type Entries = Readonly<Record<string, unknown>>;
const isName = textUpTo(MAX_NAME);

/** An object with these entries and no others. */
function entriesOf(value: unknown, ...names: string[]): Entries | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  return keys.length === names.length && names.every((name) => Object.hasOwn(value, name)) ? (value as Entries) : null;
}

function readStep(value: unknown): WorkflowStep | null {
  const entries = entriesOf(value, "tool", "settings");
  if (!entries || typeof entries.tool !== "string") return null;
  const { tool, settings } = entries;
  return steps.get(tool)?.isSettings(settings) ? { id: crypto.randomUUID(), tool, settings } : null;
}

/** Null for anything that the builder could not have made. */
export function readWorkflow(value: unknown): Workflow | null {
  const entries = entriesOf(value, "name", "steps");
  if (!entries || !isName(entries.name) || !entries.name.trim() || !Array.isArray(entries.steps)) return null;
  if (entries.steps.length === 0 || entries.steps.length > MAX_STEPS) return null;
  const list = entries.steps.map(readStep);
  return list.every((step) => step !== null) ? { id: null, name: entries.name.trim(), steps: list } : null;
}

export const plain = ({ name, steps: list }: Workflow) => ({
  name,
  steps: list.map(({ tool, settings }) => ({ tool, settings })),
});

/** The text of a file, or of the storage. `entries` are workflows as `plain` makes them. */
export const writeEnvelope = (entries: readonly unknown[], space?: number): string =>
  JSON.stringify({ format: FORMAT, version: VERSION, workflows: entries }, null, space);

/** The workflows of a file or of the storage, not yet read one by one. */
export function openEnvelope(text: string): readonly unknown[] | FileProblem {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return "not-workflows";
  }
  if (typeof value !== "object" || value === null || (value as Entries).format !== FORMAT) return "not-workflows";
  const { version } = value as Entries;
  if (typeof version === "number" && version > VERSION) return "newer";
  const entries = entriesOf(value, "format", "version", "workflows");
  return entries && version === VERSION && Array.isArray(entries.workflows) ? entries.workflows : "damaged";
}

/** Reads a file that somebody made elsewhere. One wrong entry refuses the whole file. */
export async function readWorkflowFile(file: Blob): Promise<readonly Workflow[] | FileProblem> {
  if (file.size > MAX_FILE_BYTES) return "too-large";
  const entries = openEnvelope(await file.text());
  if (typeof entries === "string") return entries;
  if (entries.length === 0 || entries.length > MAX_WORKFLOWS) return "damaged";
  const workflows = entries.map(readWorkflow);
  return workflows.every((workflow) => workflow !== null) ? workflows : "damaged";
}
