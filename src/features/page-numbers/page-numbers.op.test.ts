import { describe, expect, it } from "vitest";

import { openOutput, pdfInput, runOperation } from "../../test/operation";
import type { PageNumbersInput } from "./operation";
import pageNumbers from "./page-numbers.op";

async function settings(overrides: Partial<PageNumbersInput> = {}): Promise<PageNumbersInput> {
  return {
    file: await pdfInput([[200, 300], [200, 300], [200, 300]]),
    range: { start: 2, end: 3 },
    startNumber: 7,
    position: "bottom-center",
    fontSize: 12,
    margin: 24,
    outputName: "numbered.pdf",
    ...overrides,
  };
}

describe("page numbers operation", () => {
  it("adds content only inside the selected range", async () => {
    const { output } = await runOperation(pageNumbers, await settings());
    const pdf = await openOutput(output);
    expect(pdf.getPage(0).node.Contents()).toBeUndefined();
    expect(pdf.getPage(1).node.Contents()).toBeDefined();
    expect(pdf.getPage(2).node.Contents()).toBeDefined();
  });

  it("rejects a range outside the document", async () => {
    await expect(
      runOperation(pageNumbers, await settings({ range: { start: 1, end: 4 } })),
    ).rejects.toMatchObject({ info: { message: { key: "core.error.page-range", params: { count: 3 } } } });
  });

  it.each([
    { fontSize: Number.NaN },
    { fontSize: 7 },
    { margin: 73 },
    { startNumber: 1.5 },
    { position: "middle" as PageNumbersInput["position"] },
  ])("rejects invalid settings %o", async (invalid) => {
    await expect(runOperation(pageNumbers, await settings(invalid))).rejects.toMatchObject({
      info: { message: { key: "page-numbers.error.settings" } },
    });
  });
});
