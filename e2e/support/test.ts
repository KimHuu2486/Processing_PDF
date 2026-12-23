// Import `test` from here in every spec: it carries the automatic privacy check.
import { test as base, expect } from "@playwright/test";

import { watchPrivacy } from "./privacy";

export const test = base.extend<{ privacy: boolean; privacyGuard: void }>({
  /** Set `test.use({ privacy: false })` only for a tool that is meant to upload. */
  privacy: [true, { option: true }],
  privacyGuard: [
    async ({ context, baseURL, privacy }, use) => {
      if (!privacy) return use();
      const guard = await watchPrivacy(context, baseURL!);
      await use();
      expect(guard.violations, "a local tool must not send or fetch anything but app assets").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
