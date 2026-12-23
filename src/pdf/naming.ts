const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const MAX_BASE_LENGTH = 116;

function withoutExtension(name: string): string {
  const trimmed = name.trim();
  const lastDot = trimmed.lastIndexOf(".");
  return lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
}

function stripExtension(name: string, extension: string): string {
  return name.toLowerCase().endsWith(extension) ? name.slice(0, -extension.length) : name;
}

/** Makes a typed name safe on every system. The extension is lower case. */
export function sanitizeFileName(name: string, fallback: string, extension = ".pdf"): string {
  const fallbackBase = stripExtension(fallback, extension).trim() || "tai-lieu";
  let base = [...stripExtension(name.trim(), extension)]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("")
    .replace(/[<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/g, "")
    .trim();

  if (!base || WINDOWS_RESERVED_NAMES.test(base)) base = fallbackBase;
  base = [...base].slice(0, MAX_BASE_LENGTH).join("").replace(/[.\s]+$/g, "") || fallbackBase;
  return `${base}${extension}`;
}

/** `suffixedFileName("bao cao.pdf", "_merged")` is `bao cao_merged.pdf`. */
export function suffixedFileName(source: string, suffix: string, extension = ".pdf"): string {
  return sanitizeFileName(`${withoutExtension(source)}${suffix}`, `tai-lieu${extension}`, extension);
}
