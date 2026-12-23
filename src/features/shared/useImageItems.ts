import { useEffect, useRef, useState } from "react";

import { releaseSelectedImage, rotateImage, type SelectedImage } from "./imageItems";
import { moveItem } from "./moveItem";

/** The images of a tool. Frees each preview when its image leaves the list or the tool closes. */
export function useImageItems() {
  const [items, setItems] = useState<SelectedImage[]>([]);
  const [isEdited, setEdited] = useState(false);
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => () => latest.current.forEach(releaseSelectedImage), []);

  return {
    items,
    /** The user moved or turned images. */
    isEdited,
    add: (added: SelectedImage[]) => setItems((current) => [...current, ...added]),
    move(from: number, to: number) {
      setItems((current) => moveItem(current, from, to));
      setEdited(true);
    },
    rotate(id: string) {
      setItems((current) => current.map((item) => (item.id === id ? rotateImage(item) : item)));
      setEdited(true);
    },
    replace(id: string, image: SelectedImage) {
      const old = items.find((item) => item.id === id);
      if (old) releaseSelectedImage(old);
      setItems((current) => current.map((item) => (item.id === id ? { ...image, id } : item)));
    },
    remove(id: string) {
      const old = items.find((item) => item.id === id);
      if (old) releaseSelectedImage(old);
      setItems((current) => current.filter((item) => item.id !== id));
    },
    clear() {
      items.forEach(releaseSelectedImage);
      setItems([]);
      setEdited(false);
    },
  };
}

export type ImageItems = ReturnType<typeof useImageItems>;
