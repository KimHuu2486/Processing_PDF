import type { InputFile } from "../../platform/job";
import { coreMessage, type Localized, type Message } from "../../platform/messages";
import type { ServerOperation } from "../../platform/server";
import type { ExplainProblem } from "../../platform/serverErrors";

/** What every tool that runs only on the server sends. */
export interface ServerToolInput {
  readonly file: InputFile;
  readonly password?: string;
  readonly options?: Readonly<Record<string, unknown>>;
  readonly outputName: string;
}

export type Report = Readonly<Record<string, unknown>>;

export const count = (report: Report, key: string) => (typeof report[key] === "number" ? report[key] : 0);
export const flag = (report: Report, key: string) => report[key] === true;
export const part = (report: Report, key: string): Report =>
  typeof report[key] === "object" && report[key] !== null ? (report[key] as Report) : {};
export const list = (report: Report, key: string): readonly unknown[] =>
  Array.isArray(report[key]) ? report[key] : [];

/** Page numbers as people write them: `1-3, 8`. */
export function pageList(pages: readonly unknown[]): string {
  const ranges: [number, number][] = [];
  for (const page of pages) {
    if (typeof page !== "number") continue;
    const last = ranges.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else ranges.push([page, page]);
  }
  return ranges.map(([first, last]) => (first === last ? `${first}` : `${first}-${last}`)).join(", ");
}

export interface Findings {
  readonly title?: Message;
  readonly notes?: readonly Message[];
  readonly warnings?: readonly Message[];
}

/** Drops the entries whose condition does not hold. */
export const present = (entries: readonly (Message | false)[]) =>
  entries.filter((entry): entry is Message => entry !== false);

/** Losses that several tools report under the same name. */
export const commonWarnings = (report: Report) =>
  present([
    flag(report, "inputDamaged") && coreMessage("core.server.input-damaged"),
    flag(report, "signaturesInvalidated") && coreMessage("core.server.signatures-invalidated"),
  ]);

/** Parts of an Office file that the converter does not draw. */
export function officeWarnings(report: Report) {
  const missing = part(report, "removed");
  return present([
    count(missing, "equations") > 0 && coreMessage("core.server.no-equations", { count: count(missing, "equations") }),
    count(missing, "charts") > 0 && coreMessage("core.server.no-charts", { count: count(missing, "charts") }),
    count(missing, "smartArt") > 0 && coreMessage("core.server.no-smart-art", { count: count(missing, "smartArt") }),
  ]);
}

export interface ServerToolOptions {
  readonly tool: string;
  readonly title: Localized;
  readonly mimeType: string;
  /** Puts the report of the server into words. */
  readonly describe: (report: Report) => Findings;
  readonly explain?: ExplainProblem;
}

export function serverToolOperation({
  tool,
  title,
  mimeType,
  describe,
  explain,
}: ServerToolOptions): ServerOperation<ServerToolInput> {
  return {
    tool,
    title,
    explain,
    toRequest: ({ file, options, password }) => ({ file, options, password }),
    toOutput: ({ blob, report }, { outputName }) => ({
      files: [{ name: outputName, mimeType, blob: new Blob([blob], { type: mimeType }) }],
      ...describe(report),
    }),
  };
}
