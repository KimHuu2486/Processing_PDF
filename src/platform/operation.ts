import type { JobOutput, OperationContext } from "./job";

/**
 * Names an operation without loading its code. Keep references in a small
 * module of their own: importing one must not pull in a PDF engine.
 */
export interface OperationRef<I> {
  /** Equals the file name: `merge` is implemented by `merge.op.ts`. */
  readonly id: string;
  /** Throws a JobError. Runs before a worker starts and again inside it. */
  validate(input: I): void;
}

export interface LocalOperation<I> {
  readonly ref: OperationRef<I>;
  run(input: I, context: OperationContext): Promise<JobOutput>;
}

export function operationRef<I>(id: string, validate: (input: I) => void): OperationRef<I> {
  return { id, validate };
}

/** Default export of every `*.op.ts` file. */
export function defineOperation<I>(
  ref: OperationRef<I>,
  run: LocalOperation<I>["run"],
): LocalOperation<I> {
  return { ref, run };
}
