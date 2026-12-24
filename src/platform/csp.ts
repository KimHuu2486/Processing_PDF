/** Returns the origin of VITE_API_ORIGIN, or undefined when no backend is set. */
export function parseApiOrigin(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  const url = new URL(value.trim());
  const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) {
    throw new Error("VITE_API_ORIGIN must use https, or http on localhost");
  }
  if (url.origin !== value.trim().replace(/\/$/, "")) {
    throw new Error("VITE_API_ORIGIN must be an origin without a path");
  }
  return url.origin;
}

/** Allows the backend in the page's Content Security Policy. */
export function allowApiOrigin(html: string, origin: string | undefined): string {
  if (!origin) return html;
  const directive = "connect-src 'self'";
  if (!html.includes(directive)) throw new Error(`index.html has no "${directive}" directive`);
  return html.replace(directive, `${directive} ${origin}`);
}
