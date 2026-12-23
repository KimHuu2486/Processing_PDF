import { useEffect, useState } from "react";

/** The font that tools write into documents, under a name of its own. */
export const PAGE_FONT = "PDF page text";
const MEASURED_SIZE = 100;

let loading: Promise<void> | undefined;

async function load(): Promise<void> {
  const { default: dataUrl } = await import("../../pdf/fonts/BeVietnamPro-Regular.ttf?inline");
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) => character.charCodeAt(0));
  document.fonts.add(await new FontFace(PAGE_FONT, bytes).load());
}

export type MeasureText = (text: string, size: number) => number;

/** Close enough to place a text until the font is there. */
const estimate: MeasureText = (text, size) => 0.55 * size * text.length;

const measure: MeasureText = (text, size) => {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimate(text, size);
  context.font = `${MEASURED_SIZE}px "${PAGE_FONT}"`;
  return (context.measureText(text.normalize("NFC")).width * size) / MEASURED_SIZE;
};

/** Loads the font for a preview and returns a function that measures text in it. */
export function usePageFont(): MeasureText {
  const [isLoaded, setLoaded] = useState(false);
  useEffect(() => {
    if (typeof FontFace === "undefined") return;
    let isCurrent = true;
    loading ??= load();
    loading.then(
      () => isCurrent && setLoaded(true),
      () => {
        loading = undefined;
      },
    );
    return () => {
      isCurrent = false;
    };
  }, []);
  return isLoaded ? measure : estimate;
}
