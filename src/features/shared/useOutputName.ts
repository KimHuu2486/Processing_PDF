import { useState } from "react";

import { sanitizeFileName } from "../../pdf/naming";

/** The name of the result: a suggestion until the user types another one. */
export function useOutputName(suggestion: string) {
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? suggestion.replace(/\.pdf$/i, "");
  return {
    /** Without the extension, for a field that shows `.pdf` after it. */
    value,
    onChange: (name: string) => setTyped(name),
    fileName: sanitizeFileName(value, suggestion),
    reset: () => setTyped(null),
  };
}

export type OutputName = ReturnType<typeof useOutputName>;
