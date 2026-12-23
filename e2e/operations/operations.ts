// Drives the operation test page.
import type { Page } from "@playwright/test";

import { test as base, expect } from "../support/test";
import type { OperationPage, PageResult } from "./protocol";

export interface OutputFile {
  name: string;
  mimeType: string;
  bytes: Buffer;
}

export interface Operations {
  addFile(name: string, bytes: Uint8Array): Promise<void>;
  /** Fails the test if the job fails. Refer to files as `{ $file: name }`; other fields are added to the file. */
  run(id: string, input: unknown): Promise<{ files: OutputFile[]; warnings: PageResult["warnings"] }>;
  /** Returns the error of a job that must fail. */
  fail(id: string, input: unknown): Promise<{ code: string; key: string }>;
  page: Page;
}

export const test = base.extend<{ operations: Operations }>({
  operations: async ({ page }, provide) => {
    await page.goto("./");
    await expect(page.locator("body[data-ready]")).toBeAttached();
    const start = (id: string, input: unknown) =>
      page.evaluate(
        ([id, input]) => (window as unknown as { operationPage: OperationPage }).operationPage.run(id, input),
        [id, input] as const,
      );
    await provide({
      page,
      async addFile(name, bytes) {
        await page.evaluate(
          (file) => (window as unknown as { operationPage: OperationPage }).operationPage.addFile(file),
          { name, base64: Buffer.from(bytes).toString("base64") },
        );
      },
      async run(id, input) {
        const result = await start(id, input);
        if ("error" in result) throw new Error(`${id} failed: ${JSON.stringify(result.error)}`);
        return {
          warnings: result.warnings,
          files: result.files.map(({ name, mimeType, base64 }) => ({ name, mimeType, bytes: Buffer.from(base64, "base64") })),
        };
      },
      async fail(id, input) {
        const result = await start(id, input);
        if (!("error" in result)) throw new Error(`${id} did not fail`);
        return { code: result.error.code, key: result.error.message.key };
      },
    });
  },
});

export { expect };
