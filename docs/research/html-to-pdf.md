# HTML to PDF without a server

Evidence labels: **[M]** measured in Chromium, Firefox and WebKit from Playwright 1.62, **[A]** engineering judgement.

A browser cannot turn HTML into a PDF file from script. The three ways around that each give up something.

| | A. Print dialog | B. Picture of the page | C. Own layout |
|---|---|---|---|
| How | Sanitized HTML in a sandboxed frame, then `print()` | HTML inside an SVG, drawn on a canvas, one image per page | Headings, lists, tables, code and links go through the layout of `markdown-to-pdf` |
| Looks like the source | Yes, with its CSS [A] | Yes, with inline CSS and `data:` images only [A] | No, CSS is ignored |
| Text can be selected | Yes [A] | No | Yes |
| Result | The user picks "Save as PDF"; the app never gets the file | A download | A download |
| Page breaks | By the browser | Cut through lines unless computed by hand | Handled already |
| Effort | Small | Medium | Small to medium |

## Measured

- **Isolation of A.** A frame with `sandbox="allow-same-origin allow-modals"` and the policy `default-src 'none'; style-src 'unsafe-inline'; img-src data:` ran no script and let no request out in any browser. Chromium reports the blocked requests as failed with reason `csp`, so remote references should be removed before the frame loads [M].
- **`print()`** exists on that frame in all three browsers [M]. The dialog and the PDF it writes were not tested.
- **B depends on a detail.** With a `blob:` address the canvas becomes unreadable in Chromium and WebKit. With a `data:` address all three can read it [M].

## Limits of every local option

- A web address cannot be converted: other sites do not let a page read their content. Only an uploaded HTML file works.
- Scripts do not run, so pages that build their content with JavaScript come out empty.
- Linked styles, fonts and images are left out unless the file contains them.

## Recommendation

1. Offer **A** as the local mode. It is the only one that keeps both the design and the text, and the screen must say that the browser's print dialog saves the file.
2. Use the server (WeasyPrint, see [backend-feasibility.md](backend-feasibility.md)) for a direct download.
3. Add **C** only if a local download matters more than the design. It would reuse the existing layout, with HTML parsed on the page because a worker has no parser.
4. Do not build **B**: it gives large files without text.
