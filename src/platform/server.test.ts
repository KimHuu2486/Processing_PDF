import { afterEach, describe, expect, it, vi } from "vitest";

import type { InputFile, OperationContext } from "./job";
import { createPrivacyPolicy } from "./policy";
import { createServerTransport, type ServerOperation } from "./server";

const file: InputFile = { id: "1", name: "a.pdf", blob: new Blob(["pdf"]) };
const operation: ServerOperation<InputFile> = {
  endpoint: "/v1/test-only",
  title: { vi: "Thử", en: "Test" },
  toForm: (input) => ({ files: [input], options: { level: 2 } }),
  toOutput: (blob) => ({ files: [{ name: "out.pdf", mimeType: blob.type, blob }] }),
};
const context = (signal = new AbortController().signal): OperationContext => ({ signal, progress: () => {} });

function setup(origin: string | undefined = "https://api.example.test") {
  const policy = createPrivacyPolicy({ confirmUpload: async () => true, enforce: () => {} });
  const grant = () => policy.requestUpload({ tool: operation.title, files: [file] });
  return { policy, grant, transport: createServerTransport(origin) };
}

function stubFetch(respond: (url: string, init: RequestInit) => Promise<Response>) {
  const stub = vi.fn(respond);
  vi.stubGlobal("fetch", stub);
  return stub;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("server transport", () => {
  it("sends the agreed files without credentials and returns the output", async () => {
    const send = stubFetch(async () => new Response("result", { status: 200 }));
    const { transport, grant } = setup();
    const output = await transport.run(operation, file, await grant(), context());
    expect(output.files[0].name).toBe("out.pdf");
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://api.example.test/v1/test-only");
    expect(init).toMatchObject({ method: "POST", credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    const body = init.body as FormData;
    expect((body.get("files") as File).name).toBe("a.pdf");
    expect(body.get("options")).toBe('{"level":2}');
  });

  it("sends nothing without a valid grant", async () => {
    const send = stubFetch(async () => new Response());
    const { transport, grant } = setup();
    await expect(transport.run(operation, file, {} as never, context())).rejects.toMatchObject({ code: "local-only" });
    const used = await grant();
    await transport.run(operation, file, used, context());
    await expect(transport.run(operation, file, used, context())).rejects.toMatchObject({ code: "local-only" });
    expect(send).toHaveBeenCalledOnce();
  });

  it("is unavailable when the build has no backend", async () => {
    const send = stubFetch(async () => new Response());
    const { grant } = setup();
    const transport = createServerTransport(undefined);
    await expect(transport.run(operation, file, await grant(), context())).rejects.toMatchObject({ code: "server-unavailable" });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    [400, "invalid-input"], [413, "too-large"], [415, "unsupported-file"], [422, "invalid-input"],
    [429, "server-busy"], [503, "server-busy"], [504, "timeout"], [500, "internal"], [404, "server-unavailable"],
  ])("maps HTTP %i to %s", async (status, code) => {
    stubFetch(async () => new Response("details", { status }));
    const { transport, grant } = setup();
    await expect(transport.run(operation, file, await grant(), context())).rejects.toMatchObject({ code });
  });

  it("reports an unreachable server", async () => {
    stubFetch(async () => { throw new TypeError("Failed to fetch"); });
    const { transport, grant } = setup();
    await expect(transport.run(operation, file, await grant(), context())).rejects.toMatchObject({ code: "server-unavailable" });
  });

  const untilAborted = (_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason));
    });

  it("stops when the job is cancelled", async () => {
    stubFetch(untilAborted);
    const { transport, grant } = setup();
    const controller = new AbortController();
    const run = transport.run(operation, file, await grant(), context(controller.signal));
    controller.abort();
    await expect(run).rejects.toMatchObject({ code: "cancelled" });
  });

  it("stops an upload when Local-only Mode is turned on", async () => {
    stubFetch(untilAborted);
    const { transport, grant, policy } = setup();
    const run = transport.run(operation, file, await grant(), context());
    policy.setLocalOnly(true);
    await expect(run).rejects.toMatchObject({ code: "local-only" });
  });
});
