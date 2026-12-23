/** A choice given in the address, such as `mode` in `#/page-colors?mode=invert`. */
export function routeOption<T extends string>(name: string, allowed: readonly T[]): T | undefined {
  const query = window.location.hash.split("?")[1];
  const value = new URLSearchParams(query).get(name);
  return allowed.find((item) => item === value);
}
