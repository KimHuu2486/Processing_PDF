import DOMPurify from "dompurify";

export interface PrintableHtml {
  /** A whole document for the `srcdoc` of a sandboxed frame. */
  readonly html: string;
  /** Something that the page loads from elsewhere was left out. */
  readonly isPartial: boolean;
  /** The page has scripts, which do not run. */
  readonly hadScripts: boolean;
  /** No text and no image is left. */
  readonly isEmpty: boolean;
}

/** The frame obeys this even if something slips past the cleaning below. */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
const EMBEDDED_IMAGE = /^\s*data:image\//i;
/** These load something and mean nothing on paper. */
const LOADING_TAGS = ["iframe", "frame", "object", "embed", "video", "audio", "source", "track", "link"];
const LOADING_ATTRIBUTES = new Set(["src", "srcset", "poster", "background"]);
const REFERENCES = new Set(["href", "xlink:href"]);

function withoutOutsideCss(css: string): string {
  return css
    .replace(/@import\s*(?:url\([^)]*\)|"[^"]*"|'[^']*')?[^;]*;?/gi, "")
    .replace(/url\(\s*("[^"]*"|'[^']*'|[^)]*)\s*\)/gi, (whole, quoted: string) => {
      const target = quoted.replace(/^["']/, "");
      return target.startsWith("#") || EMBEDDED_IMAGE.test(target) ? whole : "none";
    });
}

/** Prepares an HTML file for printing: its own content and styles, no scripts, no requests. */
export function printableHtml(file: string): PrintableHtml {
  // Dropped before parsing: browsers check it against the app's own policy and report it.
  const source = file.replace(/<base\b[^>]*>/gi, "");
  const original = new DOMParser().parseFromString(source, "text/html");
  let isPartial = original.querySelector(LOADING_TAGS.join()) !== null;
  // Its own instance: hooks would otherwise apply to every use of the library.
  const purifier = DOMPurify(window);
  purifier.addHook("uponSanitizeAttribute", (node, attribute) => {
    const { attrName, attrValue } = attribute;
    if (attrName === "style") {
      const kept = withoutOutsideCss(attrValue);
      if (kept !== attrValue) isPartial = true;
      attribute.attrValue = kept;
      return;
    }
    const isLink = /^(a|area)$/i.test(node.nodeName);
    const loads = LOADING_ATTRIBUTES.has(attrName) || (REFERENCES.has(attrName) && !isLink);
    if (!loads || attrValue.startsWith("#") || (attrName !== "srcset" && EMBEDDED_IMAGE.test(attrValue))) return;
    attribute.keepAttr = false;
    isPartial = true;
  });
  purifier.addHook("uponSanitizeElement", (node) => {
    if (node.nodeName.toLowerCase() !== "style") return;
    const css = node.textContent ?? "";
    const kept = withoutOutsideCss(css);
    if (kept === css) return;
    node.textContent = kept;
    isPartial = true;
  });
  const cleaned = purifier.sanitize(source, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    USE_PROFILES: { html: true, svg: true, svgFilters: true, mathMl: true },
    ADD_TAGS: ["use"],
    FORBID_TAGS: LOADING_TAGS,
    FORBID_ATTR: ["target", "ping", "autofocus"],
  });
  const root = cleaned ?? original.createElement("html");
  const document = root.ownerDocument;
  // Following a link would replace the page that is about to be printed. The sandbox opens no
  // windows, so these go nowhere; a listener would not do, as Safari runs none in such a frame.
  root.querySelectorAll("a, area").forEach((link) => link.setAttribute("target", "_blank"));
  const head = root.querySelector("head") ?? root.insertBefore(document.createElement("head"), root.firstChild);
  const title = document.createElement("title");
  title.textContent = original.title;
  const policy = document.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = POLICY;
  head.prepend(policy, title);

  const body = root.querySelector("body");
  const content = body?.cloneNode(true) as HTMLElement | undefined;
  content?.querySelectorAll("style").forEach((style) => style.remove());
  return {
    // Without its doctype a page keeps the older layout rules that it was written for.
    html: `${original.doctype ? "<!doctype html>" : ""}${root.outerHTML}`,
    isPartial,
    hadScripts: original.querySelector("script") !== null,
    isEmpty: !content?.textContent?.trim() && !content?.querySelector("img[src], svg, hr, input, textarea"),
  };
}

/** As a browser would: the mark at the start, then the encoding the page names, then UTF-8. */
export function decodeHtml(bytes: Uint8Array): string {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const start = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
    const named = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(start)?.[1];
    try {
      return new TextDecoder(named ?? "windows-1258").decode(bytes);
    } catch {
      return new TextDecoder("windows-1258").decode(bytes);
    }
  }
}
