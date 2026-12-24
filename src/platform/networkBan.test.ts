// @vitest-environment node
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
async function banned(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((message) => message.ruleId?.startsWith("no-restricted")).length;
}

describe("network access outside platform/server.ts", () => {
  it.each([
    'void fetch("/x");',
    'void window.fetch("/x");',
    'void globalThis.fetch("/x");',
    'void self.fetch("/x");',
    "new XMLHttpRequest();",
    'new WebSocket("wss://x");',
    'new EventSource("/x");',
    'navigator.sendBeacon("/x");',
  ])("is a lint error: %s", async (code) => {
    expect(await banned(code, "src/features/merge/demo.op.ts")).toBe(1);
  }, 20_000);

  it("is allowed in the transport and in the service worker", async () => {
    expect(await banned('void fetch("/x");', "src/platform/server.ts")).toBe(0);
    expect(await banned('void fetch("/x");', "src/offline/sw.ts")).toBe(0);
    expect(await banned('void fetch("/x");', "src/offline/offline.ts")).toBe(1);
  });
});
