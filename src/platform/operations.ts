import type { LocalOperation } from "./operation";

type OperationModule = { default: LocalOperation<never> };

/** Every operation in the app, loaded on demand. Adding a file registers it. */
const modules = import.meta.glob<OperationModule>("../features/*/*.op.ts");

export const operationLoaders: ReadonlyMap<string, () => Promise<OperationModule>> = new Map(
  Object.entries(modules).map(([path, load]) => [
    path.slice(path.lastIndexOf("/") + 1, -".op.ts".length),
    load,
  ]),
);

export async function loadOperation(id: string): Promise<LocalOperation<unknown>> {
  const load = operationLoaders.get(id);
  if (!load) throw new Error(`Unknown operation ${id}`);
  return (await load()).default as LocalOperation<unknown>;
}
