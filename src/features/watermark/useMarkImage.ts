import { useEffect, useRef, useState } from "react";

import { toJobErrorInfo } from "../../platform/errors";
import { coreMessage, type Message } from "../../platform/messages";
import { releaseSelectedImage } from "../shared/imageItems";
import { type MarkImage, readMarkImage } from "./markImage";

/** The image the user chose. Frees its preview when it is replaced or the tool closes. */
export function useMarkImage() {
  const [image, setImage] = useState<MarkImage | null>(null);
  const [error, setError] = useState<Message | null>(null);
  const shown = useRef<MarkImage | null>(null);
  const latest = useRef(0);

  function show(next: MarkImage | null) {
    if (shown.current) releaseSelectedImage(shown.current);
    shown.current = next;
    setImage(next);
  }

  useEffect(
    () => () => {
      latest.current += 1;
      if (shown.current) releaseSelectedImage(shown.current);
    },
    [],
  );

  async function choose(file: File) {
    latest.current += 1;
    const request = latest.current;
    setError(null);
    try {
      const next = await readMarkImage(file);
      if (request !== latest.current) {
        if (next) releaseSelectedImage(next);
      } else if (next) {
        show(next);
      } else {
        setError(coreMessage("core.input.not-image-named", { name: file.name }));
      }
    } catch (reason) {
      if (request === latest.current) setError(toJobErrorInfo(reason).message);
    }
  }

  return {
    image,
    error,
    choose,
    clear() {
      latest.current += 1;
      setError(null);
      show(null);
    },
  };
}

export type ChosenImage = ReturnType<typeof useMarkImage>;
