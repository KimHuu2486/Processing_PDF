import { useEffect, useEffectEvent, useRef } from "react";

/** Runs after one of the values changed, not after the first render. */
export function useChanges(values: readonly unknown[], onChange: () => void) {
  const seen = useRef(values);
  const notify = useEffectEvent(onChange);
  useEffect(() => {
    const isSame = values.every((value, index) => Object.is(value, seen.current[index]));
    seen.current = values;
    if (!isSame) notify();
  }, [values]);
}
