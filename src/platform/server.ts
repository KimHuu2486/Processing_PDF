import { describeError, JobError, toJobError, type CoreErrorCode } from "./errors";
import type { InputFile, JobOutput, OperationContext } from "./job";
import type { Localized } from "./messages";
import { redeemUploadGrant, type UploadGrant } from "./policy";

// This is the only module that may use the network. ESLint enforces it.

export interface ServerOperation<I> {
  readonly endpoint: `/v1/${string}`;
  /** Named in the consent question. */
  readonly title: Localized;
  toForm(input: I): {
    readonly files: readonly InputFile[];
    readonly options: Readonly<Record<string, unknown>>;
  };
  toOutput(body: Blob, input: I): JobOutput;
}

export interface ServerTransport {
  run<I>(
    operation: ServerOperation<I>,
    input: I,
    grant: UploadGrant,
    context: OperationContext,
  ): Promise<JobOutput>;
}

const TIMEOUT_MS = 5 * 60_000;

const STATUS_CODES: Readonly<Record<number, CoreErrorCode>> = {
  400: "invalid-input",
  404: "server-unavailable",
  408: "timeout",
  413: "too-large",
  415: "unsupported-file",
  422: "invalid-input",
  429: "server-busy",
  502: "server-unavailable",
  503: "server-busy",
  504: "timeout",
};

/** `origin` is undefined when the build has no backend. */
export function createServerTransport(origin: string | undefined): ServerTransport {
  return {
    async run(operation, input, grant, context) {
      const { files, options } = operation.toForm(input);
      const revoked = redeemUploadGrant(grant, files);
      if (!origin) throw new JobError("server-unavailable");

      const body = new FormData();
      for (const file of files) body.append("files", file.blob, file.name);
      body.append("options", JSON.stringify(options));

      const signal = AbortSignal.any([context.signal, revoked, AbortSignal.timeout(TIMEOUT_MS)]);
      try {
        context.progress({ phase: "uploading", fraction: null });
        const response = await fetch(`${origin}${operation.endpoint}`, {
          method: "POST",
          body,
          signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
          cache: "no-store",
        });
        if (!response.ok) {
          throw new JobError(STATUS_CODES[response.status] ?? "internal", {
            diagnostic: `HTTP ${response.status} from ${operation.endpoint}`,
          });
        }
        return operation.toOutput(await response.blob(), input);
      } catch (error) {
        if (signal.aborted) {
          const { reason } = signal;
          throw reason instanceof DOMException && reason.name === "TimeoutError"
            ? new JobError("timeout")
            : toJobError(reason);
        }
        if (error instanceof JobError) throw error;
        throw new JobError("server-unavailable", { diagnostic: describeError(error) });
      }
    },
  };
}
