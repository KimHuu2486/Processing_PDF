import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";

import type { Progress } from "../../platform/job";
import zip from "./zip.op";

const file = (name: string, text: string) => ({ id: name + text, name, blob: new Blob([text]) });
const run = (files: ReturnType<typeof file>[], progress: (step: Progress) => void = () => {}) =>
  zip.run({ files, outputName: "ket-qua.zip" }, { signal: new AbortController().signal, progress });

async function contents(files: ReturnType<typeof file>[]) {
  const { files: [output] } = await run(files);
  const entries = unzipSync(new Uint8Array(await output.blob.arrayBuffer()));
  return Object.fromEntries(Object.entries(entries).map(([name, bytes]) => [name, strFromU8(bytes)]));
}

describe("zip", () => {
  it("puts every file in one archive, with Vietnamese names", async () => {
    expect(await contents([file("hợp đồng.pdf", "a"), file("b.pdf", "bb")])).toEqual({
      "hợp đồng.pdf": "a",
      "b.pdf": "bb",
    });
    const { files } = await run([file("a.pdf", "a")]);
    expect(files[0]).toMatchObject({ name: "ket-qua.zip", mimeType: "application/zip" });
  });

  it("keeps files that share a name, also when only the case differs", async () => {
    expect(await contents([file("a.pdf", "1"), file("a.pdf", "2"), file("A.pdf", "3"), file("a (2).pdf", "4")])).toEqual({
      "a.pdf": "1",
      "a (2).pdf": "2",
      "A (3).pdf": "3",
      "a (2) (2).pdf": "4",
    });
  });

  it("does not keep the bytes of finished files until the end", async () => {
    // Each file must have become part of a Blob before the next one is read.
    const events: string[] = [];
    const RealBlob = Blob;
    vi.stubGlobal("Blob", class extends RealBlob {
      constructor(...args: ConstructorParameters<typeof Blob>) {
        super(...args);
        events.push("blob");
      }
    });
    const spy = (name: string) => {
      const blob = new RealBlob([name]);
      blob.arrayBuffer = async () => {
        events.push(name);
        return new TextEncoder().encode(name).buffer;
      };
      return { id: name, name, blob };
    };
    await run([spy("a"), spy("b")]);
    vi.unstubAllGlobals();
    expect(events.slice(0, 3)).toEqual(["a", "blob", "b"]);
  });

  it("reports progress and refuses an empty list", async () => {
    const progress = vi.fn();
    await run([file("a.pdf", "1"), file("b.pdf", "2")], progress);
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ fraction: 1 }));
    expect(() => zip.ref.validate({ files: [], outputName: "a.zip" })).toThrow();
  });
});
