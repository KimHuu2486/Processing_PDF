import { useSyncExternalStore } from "react";

import type { Workflow } from "./workflow";
import { MAX_WORKFLOWS, openEnvelope, plain, readWorkflow, writeEnvelope } from "./workflowFile";

const KEY = "pdf-tools.workflows";

export interface Saved {
  readonly workflows: readonly (Workflow & { readonly id: string })[];
  /** Entries that cannot be read. They are kept as they are. */
  readonly unreadable: readonly unknown[];
  /** A later version of the app wrote the storage, or something else did. Nothing is written then. */
  readonly isLocked: boolean;
}

const NOTHING: Saved = { workflows: [], unreadable: [], isLocked: false };
let cache: { stored: string | null; saved: Saved } = { stored: null, saved: NOTHING };
const listeners = new Set<() => void>();

/** Entries that did not change keep their id, so that a workflow open in this tab is still found. */
function parse(stored: string | null, known: Saved["workflows"]): Saved {
  if (stored === null) return NOTHING;
  const entries = openEnvelope(stored);
  if (typeof entries === "string") return { ...NOTHING, isLocked: true };
  const unused = known.map((workflow) => ({ id: workflow.id, text: JSON.stringify(plain(workflow)) }));
  const idOf = (workflow: Workflow) => {
    const text = JSON.stringify(plain(workflow));
    const index = unused.findIndex((entry) => entry.text === text);
    return index < 0 ? crypto.randomUUID() : unused.splice(index, 1)[0].id;
  };
  const read = entries.map((entry) => ({ entry, workflow: readWorkflow(entry) }));
  return {
    workflows: read.flatMap(({ workflow }) => (workflow ? [{ ...workflow, id: idOf(workflow) }] : [])),
    unreadable: read.filter(({ workflow }) => !workflow).map(({ entry }) => entry),
    isLocked: false,
  };
}

export function readSaved(): Saved {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Storage can be blocked.
  }
  if (stored !== cache.stored) cache = { stored, saved: parse(stored, cache.saved.workflows) };
  return cache.saved;
}

/** False when the browser did not keep it. */
function write(workflows: Saved["workflows"]): boolean {
  const { unreadable, isLocked } = readSaved();
  if (isLocked || workflows.length + unreadable.length > MAX_WORKFLOWS) return false;
  const stored = writeEnvelope([...workflows.map(plain), ...unreadable]);
  try {
    localStorage.setItem(KEY, stored);
  } catch {
    return false;
  }
  cache = { stored, saved: { workflows, unreadable, isLocked } };
  listeners.forEach((listener) => listener());
  return true;
}

/** Replaces the workflow with this id, or adds it. Returns the saved one, or null when that failed. */
export function saveWorkflow(workflow: Workflow): Saved["workflows"][number] | null {
  const { workflows } = readSaved();
  const isKnown = workflows.some(({ id }) => id === workflow.id);
  const saved = { ...workflow, name: workflow.name.trim(), id: (isKnown && workflow.id) || crypto.randomUUID() };
  const next = isKnown ? workflows.map((entry) => (entry.id === saved.id ? saved : entry)) : [...workflows, saved];
  return write(next) ? saved : null;
}

export const addWorkflows = (added: readonly Workflow[]): boolean =>
  write([...readSaved().workflows, ...added.map((workflow) => ({ ...workflow, id: crypto.randomUUID() }))]);

export const removeWorkflow = (id: string): boolean =>
  write(readSaved().workflows.filter((workflow) => workflow.id !== id));

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab saved something.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const useSavedWorkflows = () => useSyncExternalStore(subscribe, readSaved);
