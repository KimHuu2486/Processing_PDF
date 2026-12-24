export interface FileRules {
  /** Extensions (`.pdf`) and types (`application/pdf`, `image/*`). Empty accepts everything. */
  accept?: readonly string[];
  maxBytes?: number;
  multiple?: boolean;
}

export interface FileRejection {
  file: File;
  reason: "type" | "size" | "count";
}

export function matchesType(fileName: string, mimeType: string, accept: readonly string[]): boolean {
  const name = fileName.toLowerCase();
  const type = mimeType.toLowerCase();
  return accept.some((entry) => {
    const rule = entry.toLowerCase();
    if (rule.startsWith(".")) return name.endsWith(rule);
    return rule.endsWith("/*") ? type.startsWith(rule.slice(0, -1)) : type === rule;
  });
}

/** Checks each file on its own, so one wrong file does not lose the others. */
export function sortFiles(files: readonly File[], { accept = [], maxBytes, multiple }: FileRules) {
  const accepted: File[] = [];
  const rejected: FileRejection[] = [];
  for (const file of files) {
    if (accept.length > 0 && !matchesType(file.name, file.type, accept)) rejected.push({ file, reason: "type" });
    else if (maxBytes !== undefined && file.size > maxBytes) rejected.push({ file, reason: "size" });
    else if (!multiple && accepted.length === 1) rejected.push({ file, reason: "count" });
    else accepted.push(file);
  }
  return { accepted, rejected };
}

/** Splits a name so the start can be shortened while the ending and extension stay visible. */
export function splitName(name: string): [head: string, tail: string] {
  const letters = Array.from(name);
  const extension = /\.[^.\s]{1,8}$/.exec(name)?.[0] ?? "";
  let start = Math.max(0, letters.length - Array.from(extension).length - 6);
  // Do not separate a letter from its combining marks.
  while (start > 0 && /\p{M}/u.test(letters[start]!)) start -= 1;
  return [letters.slice(0, start).join(""), letters.slice(start).join("")];
}
