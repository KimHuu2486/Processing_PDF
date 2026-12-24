/**
 * A name that no other file of a set has: `a.pdf` becomes `a (2).pdf` when taken. Systems that
 * ignore case see one name.
 */
export function freeName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let free = name;
  for (let copy = 2; taken.has(free.toLowerCase()); copy++) free = `${base} (${copy})${extension}`;
  taken.add(free.toLowerCase());
  return free;
}
