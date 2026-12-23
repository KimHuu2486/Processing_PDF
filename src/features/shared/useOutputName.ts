import { useState } from "react";

import { sanitizeFileName } from "../../pdf/naming";

/** The name of the result: a suggestion until the user types another one. */
export function useOutputName(suggestion: string, extension = ".pdf") {
  const [typed, setTyped] = useState<string | null>(null);
  const base = suggestion.toLowerCase().endsWith(extension) ? suggestion.slice(0, -extension.length) : suggestion;
  const value = typed ?? base;
  return {
    /** Without the extension, for a field that shows the extension after it. */
    value,
    extension,
    onChange: (name: string) => setTyped(name),
    fileName: sanitizeFileName(value, suggestion, extension),
    reset: () => setTyped(null),
  };
}

export type OutputName = ReturnType<typeof useOutputName>;
