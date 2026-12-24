let answer: Promise<boolean> | undefined;

/** Safari has no WebP encoder and returns a PNG instead. */
export function canSaveWebp(): Promise<boolean> {
  answer ??= (async () => {
    if (typeof OffscreenCanvas === "undefined") return false;
    const canvas = new OffscreenCanvas(1, 1);
    canvas.getContext("2d");
    return (await canvas.convertToBlob({ type: "image/webp" })).type === "image/webp";
  })().catch(() => false);
  return answer;
}
