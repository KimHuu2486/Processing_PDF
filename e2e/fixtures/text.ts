import { hex } from "./random";

/** F20: inputs for the text-like converters, including markup that must stay inert. */
export function textInputs(seed = 1) {
  const sample = `Tiếng Việt ${hex(seed)}\nDòng thứ hai\n`;
  return {
    utf8: Buffer.from(sample, "utf8"),
    utf8Bom: Buffer.from(`\ufeff${sample}`, "utf8"),
    utf16: Buffer.from(`\ufeff${sample}`, "utf16le"),
    crlf: Buffer.from(sample.replaceAll("\n", "\r\n"), "utf8"),
    longLine: Buffer.from(`${"x".repeat(12_000)}${hex(seed, 1)}\n`),
    markdown: Buffer.from(
      `# ${hex(seed)}\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n\`\`\`js\nconst x = 1;\n\`\`\`\n\n![remote](https://example.invalid/i.png)\n\n<script>window.__pwned = true</script>\n`,
    ),
    html: Buffer.from(
      `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://example.invalid/a.css"><h1>${hex(seed)}</h1><img src="https://example.invalid/i.png" onerror="window.__pwned=true"><script src="https://example.invalid/a.js"></script>`,
    ),
    svg: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><script>window.__pwned=true</script><image href="https://example.invalid/i.png" width="10" height="10"/><text x="10" y="50">${hex(seed)}</text></svg>`,
    ),
  };
}
