import { useEffect, useEffectEvent, useState } from "react";

const carriesFiles = (data: DataTransfer | null) => Boolean(data && [...data.types].includes("Files"));

/**
 * Takes files dropped anywhere in the window or pasted. Mount it once per screen. While it is
 * disabled a drop is still caught, so the browser does not leave the page to open the file.
 */
export function useFileIntake(onFiles: (files: File[]) => void, isEnabled = true) {
  const [isOver, setOver] = useState(false);
  const receive = useEffectEvent((data: DataTransfer | null) => {
    const files = [...(data?.files ?? [])];
    if (isEnabled && files.length > 0) onFiles(files);
    return files.length > 0;
  });

  useEffect(() => {
    // Enter and leave fire for every element on the way, so count them.
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event.dataTransfer)) return;
      depth += 1;
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event.dataTransfer)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const over = (event: DragEvent) => {
      if (carriesFiles(event.dataTransfer)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      depth = 0;
      setOver(false);
      if (!carriesFiles(event.dataTransfer)) return;
      event.preventDefault();
      receive(event.dataTransfer);
    };
    const paste = (event: ClipboardEvent) => {
      if (receive(event.clipboardData)) event.preventDefault();
    };
    document.addEventListener("dragenter", enter);
    document.addEventListener("dragleave", leave);
    document.addEventListener("dragover", over);
    document.addEventListener("drop", drop);
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("dragenter", enter);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("dragover", over);
      document.removeEventListener("drop", drop);
      document.removeEventListener("paste", paste);
    };
  }, []);

  return isEnabled && isOver;
}
