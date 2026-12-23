import { JobError } from "./errors";
import type { InputFile } from "./job";
import type { Localized } from "./messages";

declare const grantBrand: unique symbol;
/** Permission to send specific files once. Only this module can create one. */
export interface UploadGrant {
  readonly [grantBrand]: true;
}

/**
 * The consent dialog promises that the server deletes files within this time. The server client
 * refuses a server that announces more.
 */
export const MAX_KEPT_MINUTES = 10;

export interface UploadRequest {
  readonly tool: Localized;
  readonly files: readonly InputFile[];
  /** The password of the file is sent with it. */
  readonly hasPassword?: boolean;
  /** Aborts when the job is cancelled, which also withdraws the question. */
  readonly signal?: AbortSignal;
}

export interface PrivacyPolicy {
  readonly localOnly: boolean;
  /** Aborts when Local-only Mode is turned on, before the browser starts to block connections. */
  readonly blocked: AbortSignal;
  /**
   * Turning the mode on takes effect at once and aborts running uploads.
   * Turning it off needs a reload, because the browser cannot lift the
   * Content Security Policy that enforces it.
   */
  setLocalOnly(enabled: boolean): "applied" | "reload-required";
  /** Asks the user. Rejects without asking in Local-only Mode. */
  requestUpload(request: UploadRequest): Promise<UploadGrant>;
}

export interface PrivacyPolicyOptions {
  confirmUpload(request: UploadRequest): Promise<boolean>;
  /** Makes the browser itself block connections to other origins. */
  enforce(): void;
}

const STORAGE_KEY = "pdf-tools.local-only";

interface GrantDetails {
  readonly blobs: ReadonlySet<Blob>;
  /** Aborts when Local-only Mode is turned on. */
  readonly revoked: AbortSignal;
}
const grants = new WeakMap<UploadGrant, GrantDetails>();

export function createPrivacyPolicy({ confirmUpload, enforce }: PrivacyPolicyOptions): PrivacyPolicy {
  const revocation = new AbortController();
  let localOnly = false;

  function turnOn() {
    localOnly = true;
    // Running jobs use this moment to delete their files from the server.
    revocation.abort(new JobError("local-only"));
    enforce();
  }

  try {
    if (localStorage.getItem(STORAGE_KEY) === "true") turnOn();
  } catch {
    // Storage can be blocked; every upload still needs the user's consent.
  }

  return {
    get localOnly() {
      return localOnly;
    },
    blocked: revocation.signal,
    setLocalOnly(enabled) {
      try {
        if (enabled) localStorage.setItem(STORAGE_KEY, "true");
        else localStorage.removeItem(STORAGE_KEY);
      } catch {
        // The choice then lasts for this page only.
      }
      if (enabled && !localOnly) turnOn();
      return enabled === localOnly ? "applied" : "reload-required";
    },
    async requestUpload(request) {
      if (localOnly) throw new JobError("local-only");
      const agreed = await confirmUpload(request);
      if (localOnly) throw new JobError("local-only");
      if (!agreed) throw new JobError("cancelled");
      const grant = Object.freeze({}) as UploadGrant;
      grants.set(grant, {
        blobs: new Set(request.files.map((file) => file.blob)),
        revoked: revocation.signal,
      });
      return grant;
    },
  };
}

/**
 * Uses up a grant for the files about to be sent. The returned signal aborts
 * when Local-only Mode is turned on.
 */
export function redeemUploadGrant(grant: UploadGrant, files: readonly InputFile[]): AbortSignal {
  const details = grants.get(grant);
  grants.delete(grant);
  if (!details || details.revoked.aborted) throw new JobError("local-only");
  if (files.some((file) => !details.blobs.has(file.blob))) {
    throw new JobError("local-only", { diagnostic: "Upload contains a file the user did not approve" });
  }
  return details.revoked;
}

const CSP_MARKER = "data-local-only";

/**
 * Adds a second Content Security Policy to the page. Policies only ever
 * tighten, so this blocks the backend origin until the page is reloaded.
 * Workers take their policy from their own response headers and are covered by
 * the lint ban on network APIs instead.
 */
export function enforceLocalOnlyCsp(page: Document = document): void {
  if (page.head.querySelector(`meta[${CSP_MARKER}]`)) return;
  const tag = page.createElement("meta");
  tag.httpEquiv = "Content-Security-Policy";
  tag.content = "connect-src 'self'";
  tag.setAttribute(CSP_MARKER, "");
  page.head.append(tag);
}
