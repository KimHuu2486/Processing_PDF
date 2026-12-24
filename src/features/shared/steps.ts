import type { Catalog } from "../../platform/messages";
import type { ToolStep } from "./step";

/** A step whose settings are known only to the step itself. */
export type AnyStep = ToolStep<object, unknown, Catalog>;

const found = import.meta.glob<AnyStep>("../*/step.tsx", { eager: true, import: "default" });

/** Every tool that works on any file with the same settings, by its id. */
export const steps: ReadonlyMap<string, AnyStep> = new Map(Object.values(found).map((step) => [step.tool, step]));
