import { useState } from "react";

/**
 * Remembers which number fields hold text that was not accepted. A field keeps its last good value
 * meanwhile, and a job must not run with a value the user cannot see.
 */
export function useFieldChecks() {
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  return {
    hasProblem: invalid.size > 0,
    /** For `onTypedChange` of a NumberField. */
    watch: (field: string) => (value: number | null) =>
      setInvalid((current) => {
        if (current.has(field) === (value === null)) return current;
        const next = new Set(current);
        if (value === null) next.add(field);
        else next.delete(field);
        return next;
      }),
    reset: () => setInvalid(new Set()),
  };
}

export type FieldChecks = ReturnType<typeof useFieldChecks>;
