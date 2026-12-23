/** Thrown by the page copier; `toJobError` reports it as an internal error. */
export class PdfToolError extends Error {
  readonly code: "invalid-input" | "processing-failed";

  constructor(code: PdfToolError["code"], message?: string, details?: string) {
    super(details ?? message ?? code);
    this.name = "PdfToolError";
    this.code = code;
  }
}
