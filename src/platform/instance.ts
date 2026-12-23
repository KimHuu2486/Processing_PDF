import { apiOrigin } from "./backend";
import { createPrivacyPolicy, enforceLocalOnlyCsp } from "./policy";
import { createJobRunner } from "./runner";
import { createServerTransport } from "./server";
import { createUploadConsent } from "./uploadConsent";

export const uploadConsent = createUploadConsent();

export const privacyPolicy = createPrivacyPolicy({
  confirmUpload: uploadConsent.ask,
  enforce: enforceLocalOnlyCsp,
});

export const serverTransport = createServerTransport({
  origin: apiOrigin,
  blocked: privacyPolicy.blocked,
});

export const jobRunner = createJobRunner({
  createWorker: () =>
    new Worker(new URL("./operation.worker.ts", import.meta.url), {
      type: "module",
      name: "pdf-tools-operation",
    }),
  policy: privacyPolicy,
  transport: serverTransport,
});
