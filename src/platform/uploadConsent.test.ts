import { describe, expect, it, vi } from "vitest";

import { createUploadConsent } from "./uploadConsent";

const request = (name: string, signal?: AbortSignal) => ({
  tool: { vi: name, en: name },
  files: [{ id: "f", name: "a.docx", blob: new Blob(["x"]) }],
  signal,
});

describe("createUploadConsent", () => {
  it("shows a request until the user answers it", async () => {
    const consent = createUploadConsent();
    const changed = vi.fn();
    consent.subscribe(changed);
    const answer = consent.ask(request("Word"));
    expect(consent.current()?.tool.vi).toBe("Word");
    consent.answer(true);
    await expect(answer).resolves.toBe(true);
    expect(consent.current()).toBeNull();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("asks one at a time and never answers two requests at once", async () => {
    const consent = createUploadConsent();
    const first = consent.ask(request("Word"));
    const second = consent.ask(request("Excel"));
    consent.answer(true);
    await expect(first).resolves.toBe(true);
    expect(consent.current()?.tool.vi).toBe("Excel");
    consent.answer(false);
    await expect(second).resolves.toBe(false);
  });

  it("takes the question away when the job is cancelled", async () => {
    const consent = createUploadConsent();
    const job = new AbortController();
    const answer = consent.ask(request("Word", job.signal));
    job.abort();
    await expect(answer).resolves.toBe(false);
    expect(consent.current()).toBeNull();
  });

  it("does not ask for a job that is already cancelled", async () => {
    const consent = createUploadConsent();
    await expect(consent.ask(request("Word", AbortSignal.abort()))).resolves.toBe(false);
    expect(consent.current()).toBeNull();
  });
});
