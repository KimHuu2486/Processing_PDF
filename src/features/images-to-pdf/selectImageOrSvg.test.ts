import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { imageFile, stubImageDecoder } from "../../test/images";
import { selectImageOrSvg } from "./selectImageOrSvg";

const svgToPng = vi.hoisted(() => vi.fn());
vi.mock("./svgImage", () => ({ svgToPng }));

describe("selectImageOrSvg", () => {
  beforeEach(stubImageDecoder);
  afterEach(() => vi.unstubAllGlobals());

  it("replaces an SVG with its drawing and remembers what is missing", async () => {
    svgToPng.mockResolvedValue({ png: imageFile("x.png"), removedReferences: true });
    const image = await selectImageOrSvg(new File(["<svg/>"], "so-do.svg", { type: "image/svg+xml" }));
    expect(image.file).toMatchObject({ name: "so-do.svg", type: "image/png" });
    expect(image.isPartial).toBe(true);
  });

  it("leaves other images alone", async () => {
    svgToPng.mockClear();
    const file = imageFile("a.png");
    expect((await selectImageOrSvg(file)).file).toBe(file);
    expect(svgToPng).not.toHaveBeenCalled();
  });
});
