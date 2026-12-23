# Dependencies and licences

Evidence labels: **[M]** measured in this evaluation, **[D]** documented by the linked primary source, **[A]** assumption or engineering judgement. Versions and dates were read from PyPI, npm, GitHub and Docker Hub on 2026-12-23. Licence interpretation is engineering guidance, not legal advice.

## Decisions

1. **Keep PyMuPDF, pdf2docx and Ghostscript out.** Every job they were candidates for has a permissive or weak-copyleft replacement below, so the owner can still choose any licence for this repository (MIT, Apache-2.0, AGPL or none).
2. **PyMuPDF also breaks the no-AI rule.** The 2.3 wheel contains ONNX layout and table models and requires `onnxruntime` [M].
3. **Replace `pdf-lib` with `@cantoo/pdf-lib` + `@cantoo/fontkit`.** The original has had no release since 2021. The fork passed the existing type check and all 90 unit tests unchanged [M], and adds AES-256 and PDF/A metadata.
4. **Embed Be Vietnam Pro, not Noto Sans**, with `subset: true` and **no `features` option** (E1).
5. **Redact by rasterising the affected pages** (E3).
6. **PDF/A = pikepdf preparation + veraPDF verdict**, with a rasterised fallback. No Ghostscript (E5).

## 1. Licences

### Backend

| Library | Version, release | Licence | Footprint | Use | Obligations as a network service | Verdict |
|---|---|---|---|---|---|---|
| [qpdf](https://github.com/qpdf/qpdf) | 12.4.4, 2026-12-20 | Apache-2.0 | Bundled in pikepdf wheel | Structure, crypto, linearize | Notices when distributed | Use through pikepdf |
| [pikepdf](https://pypi.org/project/pikepdf/) | 10.18.5, 2026-12-18 | MPL-2.0 | 2.7 MB wheel | Core backend engine, sanitize, PDF/A | Publish changes to pikepdf's own files if distributed; does not reach our code | **Adopt** |
| [Ghostscript](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases) | 10.08.1, 2026-12-09 | AGPL-3.0 or commercial | System package | Compress, grayscale, PDF/A | See AGPL section | **Reject** |
| [PyMuPDF](https://pypi.org/project/PyMuPDF/) | 2.3, 2026-12-18 | AGPL-3.0 or commercial | 69 MB wheel + onnxruntime | Redaction, extraction | See AGPL section | **Reject** (licence and AI models) |
| [pdf2docx](https://github.com/ArtifexSoftware/pdf2docx) | 0.5.13, 2026-05-01 | MIT, but requires PyMuPDF | 0.1 MB + PyMuPDF + OpenCV | PDF to DOCX | Inherits PyMuPDF's | **Reject**; README says it is no longer maintained |
| [pdfplumber](https://pypi.org/project/pdfplumber/) | 0.11.11, 2026-11-21 | MIT | 0.06 MB | Words, lines, tables | Notices | **Adopt** |
| [pdfminer.six](https://pypi.org/project/pdfminer.six/) | 20260107 | MIT | 6.6 MB | Dependency of pdfplumber (exact pin) | Notices | Transitive |
| [pypdfium2](https://pypi.org/project/pypdfium2/) | 5.16.0, 2026-12-21 | BSD-3-Clause / Apache-2.0 + dependency licences | 4.1 MB | Rendering, page objects | Notices | **Adopt** |
| [LibreOffice](https://www.libreoffice.org/about-us/licenses/) | 26.8.4 upstream; Debian trixie installed 26.8.3 [M] | MPL-2.0, plus third-party parts | 746 MB test image (Writer + Draw + Noto) [M] | Office to PDF | Unmodified separate process: notices | **Adopt**, subject to the backend memory audit |
| [OpenCV headless](https://pypi.org/project/opencv-python-headless/) | 5.1.0.95, 2026-11-17 | Apache-2.0, [bundles LGPL-2.1 FFmpeg](https://github.com/opencv/opencv-python/blob/4.x/README.md) | 58 MB wheel | Deskew | LGPL terms if the image is distributed | **Skip**; NumPy deskew works (E7) |
| [Pillow](https://pypi.org/project/Pillow/) | 13.0.0, 2026-10-16 | MIT-CMU | 7.1 MB | Image codecs | Notices | **Adopt** |
| [python-docx](https://pypi.org/project/python-docx/) | 1.2.0, 2025-06-16 | MIT | 0.25 MB | DOCX output | Notices | **Adopt** |
| [openpyxl](https://pypi.org/project/openpyxl/) | 3.1.5, 2024-06-28 | MIT | 0.25 MB | XLSX output | Notices | **Adopt**; slow release pace |
| [WeasyPrint](https://pypi.org/project/weasyprint/) | 70.0, 2026-09-08 | BSD-3-Clause | 0.3 MB + native Pango | HTML to PDF | Notices | Optional; not tested here |
| [veraPDF](https://github.com/veraPDF/veraPDF-library#licensing) | CLI 1.30.4, image 2026-12-20 | GPL-3.0+ **or** MPL-2.0+ | 54 MB image, needs Java | PDF/A validation | Choose MPL-2.0; separate process | **Adopt** |
| [poppler-utils](https://poppler.freedesktop.org/) | 26.12.0, 2026-12-03 | GPL-2 or GPL-3 ([Debian copyright](https://metadata.ftp-master.debian.org/changelogs//main/p/poppler/poppler_25.03.0-5+deb13u4_copyright)) | System package | Test-time cross-checks | GPL source offer if the image is distributed | Tests only |

### Frontend

Bundle sizes are minified + gzip from a single-library Vite build [M].

| Library | Version, release | Licence | Size | Verdict |
|---|---|---|---|---|
| [pdf-lib](https://www.npmjs.com/package/pdf-lib) | 1.17.1, 2021-11-06 | MIT | 184 KB | **Replace**; unmaintained, no encryption |
| [@cantoo/pdf-lib](https://www.npmjs.com/package/@cantoo/pdf-lib) | 2.11.1, 2026-09-15 | MIT | 261 KB | **Adopt** |
| [@pdfme/pdf-lib](https://www.npmjs.com/package/@pdfme/pdf-lib) | 6.2.8, 2026-10-21 | MIT | not measured | Not needed |
| [@pdf-lib/fontkit](https://www.npmjs.com/package/@pdf-lib/fontkit) | 1.1.1, 2020-11-28 | MIT | 359 KB | **Do not combine with cantoo**; subsetting crashes |
| [@cantoo/fontkit](https://www.npmjs.com/package/@cantoo/fontkit) | 2.0.12, 2026-09-11 | MIT | 167 KB | **Adopt** |
| [pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist) | 6.5.438 (repo has 6.2.108) | Apache-2.0; separate licences for its wasm and fonts | existing | Keep; ship its `LICENSE_*` files |
| [@neslinesli93/qpdf-wasm](https://www.npmjs.com/package/@neslinesli93/qpdf-wasm) | 0.3.1, 2026-11-03 | ISC wrapper, Apache-2.0 qpdf 12.2.0 | 444 KB wasm | Optional; tarball has no qpdf licence, so add notices |
| [qpdf-wasm](https://www.npmjs.com/package/qpdf-wasm) / [qpdf-run](https://www.npmjs.com/package/qpdf-run) | 0.1.0 / 0.2.1 | Apache-2.0 / MIT | 677 / 588 KB wasm | Larger; qpdf-run embeds qpdf 11.10 |
| [@embedpdf/pdfium](https://www.npmjs.com/package/@embedpdf/pdfium) | 2.15.1, 2026-09-16 | MIT on npm, [Apache-2.0 in the repo](https://github.com/embedpdf/embed-pdf-viewer/blob/main/LICENSING.md) | 2.15 MB wasm | Not needed; pdf.js renders |
| [@hyzyla/pdfium](https://www.npmjs.com/package/@hyzyla/pdfium) | 3.0.1, 2026-12-03 | MIT | 14.2 MB unpacked | Not needed |
| [fflate](https://www.npmjs.com/package/fflate) | 0.8.4, 2026-12-07 | MIT | 7 KB | **Adopt**; cantoo already uses it |
| [marked](https://www.npmjs.com/package/marked) | 18.4.4, 2026-12-22 | MIT | 23 KB | **Adopt**; no runtime dependencies |
| [DOMPurify](https://www.npmjs.com/package/dompurify) | 3.5.2, 2026-12-20 | MPL-2.0 **or** Apache-2.0 | 14 KB | **Adopt** under Apache-2.0 |
| [PptxGenJS](https://www.npmjs.com/package/pptxgenjs) | 4.0.1, 2025-06-26 | MIT | 131 KB | Adopt late, lazy-loaded; see the audit note in section 4 |
| [vite-plugin-pwa](https://www.npmjs.com/package/vite-plugin-pwa) | 2.0.0, 2026-10-03 | MIT | Dev only | **Adopt**; peer range includes Vite 8 |
| [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro) | Google Fonts main | OFL-1.1 | 133 KB TTF | **Adopt**; ship `OFL.txt` |
| [Noto Sans](https://github.com/notofonts/latin-greek-cyrillic) | main | OFL-1.1 | 622 KB TTF | Server fallback only |

PWA choice: a hand-written service worker still needs a generated list of hashed assets, base-path handling and cache versioning. vite-plugin-pwa supplies these at build time, at the cost of a large dev-only Workbox tree. Not used: see D19 in [DECISIONS.md](DECISIONS.md).

### What AGPL means here

- **Section 13** ([text](https://github.com/spdx/license-list-data/blob/main/text/AGPL-3.0-only.txt)) says that *if you modify the Program*, users interacting with it over a network must be offered the Corresponding Source [D].
- **PyMuPDF** is imported into our process. The cautious reading is that our backend and PyMuPDF form one combined work, so the backend must be offered under AGPL-compatible terms with full source. Distributing a Docker image also triggers the ordinary copyleft terms [A].
- **Ghostscript** run unmodified as a separate process has a reasonable argument that section 13 is not triggered [A]. Artifex publicly disagrees for hosted use: its [FAQ](https://ghostscript.com/faq/) says deploying in a SaaS environment requires a commercial licence [D]. For a free service this is an avoidable dispute.
- **pdf2docx** is now MIT, but it cannot run without PyMuPDF. The MIT label does not remove the AGPL obligation.
- **A public repository is not enough.** There is no `LICENSE` file today, so visitors have no permission to reuse the code. That does not meet AGPL terms.

If the owner later chooses AGPL-3.0 for the project, Ghostscript becomes an option for grayscale and hard PDF/A cases. PyMuPDF would still fail the no-AI rule.

## 2. Capability map

"cantoo" is `@cantoo/pdf-lib`. Rows are [A] unless an experiment is cited.

| # | Capability | Recommended library and algorithm | Alternative / risk |
|---|---|---|---|
| 01 | Merge | cantoo `copyPages` in a worker | pikepdf for very large files |
| 02 | Advanced split | cantoo `copyPages` per range, fflate ZIP | |
| 03 | Organize | cantoo `copyPages` in the new order | |
| 04 | Extract | cantoo `copyPages` | |
| 05 | Remove | cantoo: copy the remaining pages | Avoid `removePage`; objects may stay in the file |
| 06 | Rotate | cantoo `/Rotate` | |
| 07 | Remove blank | pdf.js low-resolution render, ink ratio, user confirms | Faint scans: expose the threshold |
| 08 | Insert blank | cantoo `insertPage`, neighbour's size | |
| 09 | Reverse | cantoo `copyPages` reversed | |
| 10 | Alternate/mix | cantoo interleaved `copyPages` | |
| 11 | Compress | Server: pikepdf + Pillow downsample to display DPI (E6) | Browser: canvas recompress; CMYK is left alone |
| 12 | Repair | pikepdf recovery open and resave | Fallback: pypdfium2 resave; report pages lost |
| 13 | Optimize | pikepdf object streams, Flate recompress, drop unused resources | |
| 14 | Grayscale | Browser: rasterise with a clear warning | Server: rewrite colour operators with pikepdf; hard for ICC, patterns, shadings |
| 15 | Deskew | pypdfium2 render + NumPy projection profile (E7), apply as a page transform | |
| 16 | Linearize | pikepdf `save(linearize=True)` | qpdf-wasm locally |
| 17 | Remove metadata | cantoo: delete Info and XMP | Sanitize (54) for deeper cleaning |
| 18 | Images to PDF | cantoo embed; canvas for WebP/BMP | |
| 19 | Word to PDF | LibreOffice headless | Font substitution changes layout |
| 20 | Excel to PDF | LibreOffice headless | Wide sheets split; offer fit-to-width |
| 21 | PowerPoint to PDF | LibreOffice headless | |
| 22 | TXT | cantoo + Be Vietnam Pro, own line wrapping | |
| 23 | Markdown | marked tokens to cantoo layout | Limit the supported syntax and document it |
| 24 | HTML | Browser: DOMPurify + print dialog | Server: WeasyPrint with **all URL fetching blocked** (SSRF) |
| 25 | SVG | DOMPurify, then canvas raster to PDF | cantoo `embedSvg` keeps vectors; coverage unverified |
| 26 | Scan | Existing scan feature, canvas homography | |
| 27–29 | JPG / PNG / WebP | pdf.js render, canvas `toBlob`, fflate | Check WebP encoder support at runtime |
| 30 | PDF to Word | pdfplumber + python-docx (E4) | LibreOffice import clips text (E4) |
| 31 | PDF to Excel | pdfplumber tables + openpyxl | Ruled tables first; borderless is heuristic |
| 32 | PDF to PowerPoint | pdf.js images + PptxGenJS | Hand-written OOXML with fflate |
| 33 | PDF to TXT | pdf.js `getTextContent`, group by baseline | Scans have no text; say so |
| 34 | PDF/A | pikepdf prepare + veraPDF (E5) | Rasterised PDF/A fallback |
| 35 | Extract images | pikepdf `PdfImage` | Browser: pdf.js operator list |
| 36 | PDF to HTML | pdfplumber positioned text + extracted images, escaped | |
| 37 | Edit | Overlay with cantoo; do not claim in-place text editing | |
| 38 | Annotate | cantoo low-level annotations with appearance streams | |
| 39 | Watermark | cantoo text/image with opacity | |
| 40 | Page numbers | cantoo + Be Vietnam Pro | |
| 41 | Crop | cantoo CropBox | Hidden content remains; tell the user |
| 42 | Resize | cantoo `embedPage` scaled on a new page | Links and forms are lost unless remapped |
| 43 | Header/footer | cantoo + Be Vietnam Pro | |
| 44 | Margins | cantoo MediaBox expansion or `embedPage` | |
| 45 | Background | cantoo: prepend a content stream | Opaque source pages hide it |
| 46 | Hyperlinks | cantoo link annotations; allow http, https, mailto | |
| 47 | Metadata | cantoo setters | Keep XMP consistent |
| 48 | Bookmarks | cantoo low-level outline tree | |
| 49 | Protect | cantoo `encrypt`, AES-256 (E2) | qpdf-wasm |
| 50 | Unlock | cantoo `load({password})` + save (E2); password required | qpdf-wasm |
| 51 | Change password | cantoo load, encrypt, save | qpdf-wasm (E2) |
| 52 | Permissions | cantoo `permissions`; can run locally (E2) | Advisory only; viewers may ignore them |
| 53 | Redact | pypdfium2 raster of affected pages + pikepdf scrub (E3) | Object removal deletes too much |
| 54 | Sanitize | `pikepdf.sanitize` | It keeps XFA, forms, annotations and metadata; handle separately |
| 55 | Sign | cantoo image/path overlay | Visual signature, not a digital certificate |
| 56 | Fill | cantoo form API + Be Vietnam Pro appearances | XFA unsupported |
| 57 | Create form | cantoo form API | |
| 58 | Flatten | cantoo `form.flatten()` | Fallback: rasterise |
| 59 | Reset | cantoo: restore `/DV` or clear | |
| 60–61 | Form data export / import | cantoo fields to and from JSON/CSV; validate names and types | Escape spreadsheet formulas in CSV |
| 62 | Viewer | pdf.js | |
| 63 | Compare | pdf.js text diff + canvas pixel diff | |
| 64 | Info | pdf.js metadata + cantoo | |
| 65 | N-up | cantoo `embedPages` | |
| 66 | Booklet | cantoo `embedPages`, imposition order | |
| 67 | Split in half | cantoo: two copies with half CropBoxes | Hidden half remains in each page |
| 68 | Invert | cantoo white rectangle with Difference blend | Fallback: rasterise |
| 69–70 | Extract / add attachments | cantoo `getAttachments` / `attach` | Sanitise extracted file names |

## 3. Experiments

Scripts, fixtures and outputs are in `/tmp/claude-1000/s/828836679353/scratchpad/licensing-libs/` (temporary). Fixtures were synthetic: a 3-page Vietnamese document and a 6-page, 23.4 MB image document. Results show feasibility, not coverage of real-world files.

### E1. Vietnamese text with a subset font

`node scripts/vn.mjs`, `vn2.mjs`; checked with `pdftotext`, pdfminer and pixel comparison in PDFium and Poppler. The text covered every Vietnamese vowel with tone marks in both cases, plus đ/Đ.

| Library + fontkit | Result with `subset: true` |
|---|---|
| pdf-lib + @pdf-lib/fontkit | Works |
| **@cantoo/pdf-lib + @cantoo/fontkit** | **Works; pixel-identical to the row above; 20.7 KB PDF** |
| @cantoo/pdf-lib + @pdf-lib/fontkit | Throws `Cannot read properties of undefined (reading 'pos')` |
| pdf-lib + @cantoo/fontkit | Throws `encodeStream is not a function` |

- **Passing `features` to `@cantoo/fontkit` turned digits into superscripts.** Text extraction still passed, so tests need a rendered comparison.
- **Noto Sans loses the dot below** in ẹ, ị, ọ, ụ on extraction. It looks right on screen, but copy and search break.
- With `subset: false` and default features, both fonts failed the extraction check.
- Normalise input to NFC first.

### E2. Browser encryption

A Vite production build ran in headless Chrome 152 and made no external requests. Native qpdf checked the output.

| Operation | qpdf-wasm (worker) | cantoo |
|---|---|---|
| Encrypt 0.3 MB | 56 ms | 219 ms |
| Encrypt 23.4 MB | 599 ms | 1430 ms |
| Decrypt | 56 ms, same text | 86 ms, same text (qpdf-encrypted input) |
| Wrong password | Exit code 2 | `Password incorrect` |
| Change password | Works | Not run as one step |

Encrypted files were AES-256 (`R = 6`, AESv3) and refused to open without the password. A Vietnamese password and the no-copy, no-modify permissions worked in both. qpdf-wasm printed no error text, so rely on exit codes.

### E3. Redaction without PyMuPDF

`scripts/redact.py`. The secret was placed in page text, an image, the title, a bookmark, an annotation and an attachment.

| Method | Text extractors finding it (of 3) | Raw matches | Secret image | Untouched pages keep text |
|---|---|---|---|---|
| Source | 3 | 9 | present | yes |
| Black rectangle only (control) | 3 | 9 | present | yes |
| **Raster page + scrub** | **0** | **0** | **gone** | **yes** |
| PDFium object removal + scrub | 0 | 0 | gone | yes |

The extractors were Poppler, pdfminer and pypdf. Raw matching covered decompressed streams and strings in UTF-8 and UTF-16.

- Object removal works on whole text objects. On a LibreOffice PDF, redacting one word deleted 17 words.
- The redacted page loses selectable text; the UI must say so.
- The scrub also removes bookmarks, forms, attachments, tags and metadata from the whole document.
- Embedded subset fonts can still hint at which characters were used if other pages share the font.

### E4. PDF to DOCX

| Method | Word recall in the file | Structure | Rendered result |
|---|---|---|---|
| **pdfplumber + python-docx** (0.15 s, 58 MB) | 1.000 | 12 paragraphs, 1 real table, 3 images | Readable, editable; side-by-side images stack |
| LibreOffice `writer_pdf_import` (0.5 s, 300 MB container peak) | 1.000 | 50 text frames, no table | Closer placement, but line ends clipped |

LibreOffice rendered with a substitute font, which contributed to the clipping. Multi-column pages, rotated text, lists and borderless tables were not tested. Label the feature as producing an editable approximation.

### E5. PDF/A-2b

veraPDF 1.30.4 gave every verdict: `docker run --rm -v DIR:/data verapdf/cli:latest -f 2b --format text FILE`.

| Input | Method | veraPDF |
|---|---|---|
| Text drawn by cantoo | cantoo `convertToPDFA` | PASS |
| Text drawn by cantoo | `pikepdf.pdfa.save` | PASS |
| LibreOffice PDF, Chrome PDF | `pikepdf.pdfa.prepare` + save | PASS |
| Non-embedded Helvetica | `pikepdf.pdfa.prepare` + save | **FAIL** |
| Non-embedded Helvetica; CMYK and transparency | Raster pages + `pikepdf.pdfa.save` | PASS |
| DOCX | LibreOffice direct PDF/A export | PASS |
| Same two hard files | Ghostscript 10.08 (comparison) | PASS |

- `pikepdf.pdfa.save` validates by allowlist and refused the ordinary LibreOffice and Chrome files. A refusal may be a false alarm, so veraPDF must decide.
- veraPDF checked three small files in 1.8 s with a 165 MB peak under a 512 MB limit.
- Flow: prepare, validate; on failure offer the raster version and validate that. Never label an unvalidated file PDF/A.

### E6. Image recompression

`scripts/compress.py fx/photos.pdf OUT 150 75` against `gs -dPDFSETTINGS=/ebook`.

| Method | Size | Time | Peak memory | PSNR at 150 DPI |
|---|---|---|---|---|
| Source | 23.4 MB | | | |
| pikepdf + Pillow | 6.8 MB | 0.6 s | 80 MB | 42.9–47.8 dB on changed images |
| Ghostscript | 0.37 MB | 2.0 s | 33 MB | 40.9–48.0 dB |

pikepdf left one 6.4 MB CMYK image untouched, which accounts for almost all of the gap. The five RGB images became about 69 KB each. Text was unchanged in both. Skip masks, `/Decode` arrays and CMYK, and keep the original stream when the new one is not smaller.

### E7. Deskew without OpenCV

`scripts/deskew.py` recovered applied skews of 0°, 2.3°, −1.15° and 6.4° exactly to 0.05°, at 0.4–0.5 s per page. One clean page was used; noisy scans were not tested.

### Migration check

The source was copied to scratch with `pdf-lib` resolved to `@cantoo/pdf-lib` 2.11.1. Type check passed, and 90/90 unit tests passed, the same as the original package. E2E tests were not run.

## 4. Pinned dependencies

### Frontend

| Package | Pin | Why |
|---|---|---|
| `@cantoo/pdf-lib` | 2.11.1 | Replaces `pdf-lib`; imports in `src/pdf/engine.ts` and `src/pdf/errors.ts` change by name only |
| `html-entities` | 2.6.1 | Peer dependency of cantoo |
| `@cantoo/fontkit` | 2.0.12 | Only fontkit whose subsetting works with cantoo |
| `pdfjs-dist` | 6.2.108 | Keep the installed version; upgrade to 6.5.438 separately |
| `fflate` | 0.8.4 | ZIP output |
| `marked` | 18.4.4 | Markdown |
| `dompurify` | 3.5.2 | HTML, SVG and Markdown sanitising |
| `pptxgenjs` | 4.0.1 | Add only with capability 32, lazy-loaded |
| `@neslinesli93/qpdf-wasm` | 0.3.1 | Optional: local linearize/repair, or if cantoo encryption proves insufficient |
| `vite-plugin-pwa` (dev) | 2.0.0 | Precache manifest and service worker |

`npm audit` found 0 vulnerabilities in the set cantoo, fontkit, qpdf-wasm, fflate, marked, DOMPurify and pdfjs-dist 6.5.438. All of it is MIT, ISC, Apache-2.0, 0BSD or dual MPL/Apache.

PptxGenJS pulls `image-size`, which has two high-severity denial-of-service advisories. Its `browser` field excludes `image-size` from browser bundles, so users should not be exposed, but the audit will still fail. Overriding `image-size` to 2.4.0 is outside the affected range (0.6.3–2.0.2) and is untested.

Vendor `BeVietnamPro-Regular.ttf` from Google Fonts for embedding. The Fontsource package splits the font by script, so no single file covers a full Vietnamese sentence.

### Backend

Python 3.13. The full list, plus OpenCV, resolved together for `manylinux_2_28`.

```text
fastapi==0.168.4            # API
uvicorn==0.58.0             # ASGI server
python-multipart==0.0.37    # uploads
pikepdf[pdfa]==10.18.5      # structure, repair, sanitize, linearize, PDF/A
Pillow==13.0.0              # image recompression; pdfplumber needs >=13
pypdfium2==5.16.0           # rendering; pdfplumber needs >=5.15.2
pdfplumber==0.11.11         # text and tables; pins pdfminer.six==20260107
python-docx==1.2.0          # PDF to Word
openpyxl==3.1.5             # PDF to Excel
numpy==2.5.5                # deskew
```

All resolved Python packages are permissive except pikepdf (MPL-2.0). Generate a hash-locked file with `uv pip compile --generate-hashes`.

System components: LibreOffice Writer/Calc/Impress `-nogui`, `fonts-noto-core`, Be Vietnam Pro, and veraPDF 1.30.4 with a headless Java runtime. Add `weasyprint==70.0` only if server-side HTML conversion is approved.

## Not verified

- Behaviour inside Render Free's CPU and memory limits, and LibreOffice with real Office files.
- Firefox and Safari; only Chrome was used.
- Grayscale by colour rewriting, WeasyPrint, PptxGenJS output and the PWA plugin.
- Regenerating the repository lockfile. npm refused with `EALLOWREMOTE` on a Tailwind tarball in this environment; the setting was not changed.

## Recommendations for the coordinator

1. Exclude PyMuPDF, pdf2docx and Ghostscript, and add a CI check that rejects them.
2. Migrate to `@cantoo/pdf-lib` and `@cantoo/fontkit` together, before building new tools.
3. Provide one shared font helper: Be Vietnam Pro, NFC, `subset: true`, no `features`. Cover it with a rendered-image test that includes digits.
4. Ship redaction as rasterised pages plus document scrub, and test it with independent extractors and the black-rectangle control.
5. Gate PDF/A on veraPDF. If Java does not fit the host, disable the feature instead of trusting an unvalidated file.
6. Run Protect, Unlock, Change Password and Permissions in the browser, so passwords never leave the device.
7. Ask the owner to choose a `LICENSE`. This dependency set does not force one; MIT or Apache-2.0 are straightforward.
8. Add a third-party notices file covering fonts (OFL), pdf.js wasm, pikepdf and any qpdf-wasm build.
9. Describe PDF to Word as an editable approximation, and leave OpenCV out of the image.
10. Resolve the npm `EALLOWREMOTE` policy before the lockfile changes.
