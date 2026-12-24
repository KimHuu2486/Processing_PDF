import type { JobErrorInfo } from "../../src/platform/errors";
import type { Message } from "../../src/platform/messages";

/** A file on its way into or out of the page. */
export interface PageFile {
  readonly name: string;
  readonly base64: string;
}

export interface PageResult {
  readonly files: readonly (PageFile & { readonly mimeType: string })[];
  readonly warnings: readonly Message[];
}

/** What `src/test/operationPage.ts` puts on `window.operationPage`. */
export interface OperationPage {
  /** Adds a file; operation inputs refer to it as `{ $file: name }`. */
  addFile(file: PageFile): void;
  run(id: string, input: unknown): Promise<PageResult | { error: JobErrorInfo }>;
  cancel(): void;
  /** Draws an SVG on the page, as the images-to-pdf tool must before its job. */
  svgToPng(name: string): Promise<PageFile & { readonly removedReferences: boolean }>;
}
