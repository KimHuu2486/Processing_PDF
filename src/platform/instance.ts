import { parseApiOrigin } from "./csp";
import { createPrivacyPolicy, enforceLocalOnlyCsp } from "./policy";
import { createJobRunner } from "./runner";
import { createServerTransport } from "./server";

export const privacyPolicy = createPrivacyPolicy({
  // No tool uses a server yet. Until there is a consent dialog, the answer is no.
  confirmUpload: async () => false,
  enforce: enforceLocalOnlyCsp,
});

export const jobRunner = createJobRunner({
  createWorker: () =>
    new Worker(new URL("./operation.worker.ts", import.meta.url), {
      type: "module",
      name: "pdf-tools-operation",
    }),
  policy: privacyPolicy,
  transport: createServerTransport(parseApiOrigin(import.meta.env.VITE_API_ORIGIN)),
});
