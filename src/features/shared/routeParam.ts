/** A value from the address, as in `#/merge?mode=alternate`. Links use these to open a tool in a certain state. */
export function routeParam(name: string): string | null {
  return new URLSearchParams(window.location.hash.split("?")[1]).get(name);
}

/** The value if it is one of the options. */
export function routeOptionOrNone<T extends string>(name: string, options: readonly T[]): T | undefined {
  const value = routeParam(name);
  return options.find((option) => option === value);
}

/** The value if it is one of the options, or else the first option. */
export function routeOption<T extends string>(name: string, options: readonly [T, ...T[]]): T {
  return routeOptionOrNone(name, options) ?? options[0];
}
