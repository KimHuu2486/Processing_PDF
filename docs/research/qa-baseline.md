# QA baseline, feature inventory and QA plan

Commit `ba0d82b`, branch `feature/pdf-tools-v2`. Host: CachyOS, Node 24.22.3, Playwright 1.62.0.

Claim marks: **[M]** measured here, **[C]** read from code (file:line, relative to `src/`), **[D]** documented (URL), **[A]** assumed.

## 1. Baseline results [M]

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` | 90/90, 19 files |
| `npm run build` | pass; chunk warning: `toolUtils` 860 kB, `index` 490 kB, `pdf.worker.min` 1,262 kB |
| E2E chromium (host) | 15 passed |
| E2E firefox (host) | 14 passed, 1 skipped |
| E2E mobile (host) | 14 passed, 1 skipped |
| E2E webkit (host) | **cannot launch**: 15 failed, both attempts each |
| E2E webkit (Docker) | 14 passed, 1 skipped |

Effective total (host chromium/firefox/mobile + Docker webkit): **57 passed, 3 skipped, 0 failed, 0 flaky**. The 3 skips are the offline test, limited to chromium by `e2e/pdf-tools.spec.ts:111`.

Host run: `npx playwright test --workers=2 --retries=1` → `43 passed, 15 failed, 2 skipped (35.3s)`.

WebKit launch error on the host (no `sudo` used, nothing installed system-wide):

```
Error: browserType.launch:
  Host system is missing dependencies to run browsers.
  sudo apt-get install libicu74 libflite1
```

Playwright also prints `your OS is not officially supported ... downloading fallback build for ubuntu24.04-x64`.

Working alternative (run on a copy of the repo so the container does not write into the workspace):

```sh
docker run --rm --init --memory=2g --shm-size=512m --user $(id -u):$(id -g) -e HOME=/tmp \
  -v <repo-copy>:/work -w /work mcr.microsoft.com/playwright:v1.62.0-noble \
  npx playwright test --project=webkit --workers=2
# v24.18.0 ... 1 skipped, 14 passed (18.9s)
```

The image is 3.52 GB [M]. Its tag must follow the installed Playwright version.

`test-results/`, `playwright-report/`, `dist/` are ignored by `.gitignore` and do not show in `git status` after the runs. At `ba0d82b` all of `docs` was ignored; `f0cc6cb`, committed during this audit, narrowed that to `docs/superpowers/`, so this report is visible to git. That commit changes no source.

## 2. Defects and gaps found (not fixed)

| # | Severity | Finding | Evidence |
|---|---|---|---|
| 1 | High | Page-numbers and crop scroll horizontally on every width 320-430 px once a file with a long name is loaded (page 537 px and 529 px wide). A short name does not overflow. | [M] 58-char name; `features/pageNumbers/PageNumbersTool.tsx:171-174`, `features/crop/CropTool.tsx:280-283`. Cause [A]: grid child without `min-w-0` around `truncate` text. |
| 2 | High for offline | Offline navigation to a tool not yet opened shows the error boundary "Công cụ gặp sự cố". No service worker exists. | [M] `app/toolRegistry.ts:13-47` (lazy chunks) |
| 3 | High for backend | CSP `connect-src 'self'` will block every call to a backend on another origin. | [C] `index.html:13` |
| 4 | Medium | Automated a11y: `color-contrast` violations in loaded states of merge, organize, page-numbers, crop. The only axe test scans the empty home page. | [M] wcag2a/aa/21aa/22aa |
| 5 | Medium | Crop corner handles are focusable buttons with pointer handlers only; keyboard can move the box but not resize it (numeric inputs are the fallback). Radios render 13×13 px inside a 44 px label. | [C] `features/crop/CropTool.tsx:165-185,372-387`; sizes [M] |
| 6 | Low | English "north-west" etc. inside a Vietnamese aria-label. | [C] `features/crop/CropTool.tsx:376` |
| 7 | Low | Merge output name is always `merged.pdf`; `defaultOutputName("merge")` is unused by the tool. | [C] `features/merge/MergeTool.tsx:33`, `pdf/naming.ts:43` |
| 8 | Info | No "By KimHuu" anywhere; footer and privacy dialog claim no server exists. | [C] grep; `app/AppShell.tsx` footer, `components/Warnings.tsx:41-52` |
| 9 | Info | Default base is `/processing-pdf/`; the repo name is `Processing_PDF` (Pages workflow overrides it). Render Static Site needs `VITE_BASE_PATH=/`. E2E hardcodes `/processing-pdf/`. | [C] `vite.config.ts:5`, `.github/workflows/pages.yml`, `e2e/pdf-tools.spec.ts:30` |
| 10 | Risk | PDF.js gets no `wasmUrl`, `cMapUrl` or `standardFontDataUrl`, and CSP has no `wasm-unsafe-eval`: JPX scans, CJK and non-embedded fonts may preview or rasterise wrongly. | [A] from `features/shared/pdfJs.ts`, `pdfDocuments.ts:62`; needs fixtures F14-F16 |

Also measured on all 8 routes with files loaded (no processing run): 0 external requests, 0 console errors. Below 44 px: the skip link (250×40) and the two crop radios.

## 3. Regression checklist: the 7 existing tools

Source is **[C]** unless a line says [E2E] (covered by the current suite).

### Shared (file admission, job, result, shell)
- [ ] Hash routes `#/merge … #/crop`; trailing slash and query ignored (`app/useHashRoute.ts:3-10`); unknown route shows "Không tìm thấy công cụ".
- [ ] Route change sets the title, scrolls to top, focuses `#main-content` (`app/App.tsx`).
- [ ] Each tool is lazy-loaded with "Đang mở công cụ…"; a render error shows the error boundary with reload.
- [ ] PDF admitted if MIME is `application/pdf` or name ends `.pdf`; page count read with PDF.js (`features/shared/toolUtils.ts:10-19`).
- [ ] Encrypted: "PDF có mật khẩu hoặc được mã hóa…"; damaged: "PDF bị hỏng hoặc có cấu trúc không hợp lệ" [E2E damaged]; 0 bytes: "File PDF rỗng" (`features/shared/pdfDocuments.ts:38-40,59`).
- [ ] Bad files are listed by name in one alert; good files in the same batch are kept [E2E].
- [ ] Reading shows "Đang kiểm tra tệp i/n" and "Hủy đọc tệp"; cancel adds nothing and re-enables the picker [E2E].
- [ ] Total > 50 MiB warns before reading; > 200 pages warns after reading; "Vẫn tiếp tục" / "Hủy". No hard limit (`features/shared/useFileAdmission.ts:105-112,125-132`).
- [ ] At most 2 PDF loads and 3 preview renders at once; preview capped at 2 MP CSS, 4 MP device, 4096 px (`features/shared/pdfPreview.tsx:13-16`).
- [ ] Single-file dropzones silently take only the first dropped file (`components/FileDropzone.tsx:49-50`).
- [ ] Processing runs in one Web Worker; a second job returns "busy" (`workers/pdfWorkerClient.ts:54-56`).
- [ ] Progress bar with percentage; "Hủy xử lý" terminates the worker and returns to idle (`features/shared/usePdfJob.ts:139-144`).
- [ ] Leaving the route cancels the job and revokes the result URL.
- [ ] Result card: name, size, "Tải PDF xuống", "Xử lý tệp khác".
- [ ] "Làm lại" appears only when there is state and asks for confirmation [E2E].
- [ ] Output name is sanitised: control chars removed, `<>:"/\|?*` → `-`, reserved Windows names replaced, 116 chars + `.pdf` (`pdf/naming.ts:11-33`).
- [ ] Encrypted PDFs are never processed (`ignoreEncryption: false`, `pdf/engine.ts:82-85`); source metadata is not updated.
- [ ] Sortable lists: pointer drag (8 px threshold), keyboard drag (Space, arrows, Escape), move-back/forward buttons, Vietnamese announcements (`components/SortableGrid.tsx`).
- [ ] Privacy dialog opens from header/menu and footer; skip link focuses main.
- [ ] Mobile menu (< lg) lists all 7 tools; header shows 4 tools on desktop.

### Merge
- [ ] Needs ≥ 2 PDFs (button disabled below 2); files can be added repeatedly; same names allowed [E2E].
- [ ] First-page thumbnail, name, page count, size per file; totals line.
- [ ] Reorder and remove; output follows list order and keeps page sizes [E2E].
- [ ] Picker disabled while reading, processing and after completion.
- [ ] Default output `merged.pdf`.
- [ ] Outlines, forms, attachments are not guaranteed to survive (README; pages copied with `copyPages`).

### Split
- [ ] One PDF, one continuous 1-based inclusive range, defaults to all pages [E2E].
- [ ] Invalid range (non-integer, < 1, end < start, > count) shows "Khoảng trang phải nằm trong 1–N…".
- [ ] Output name follows the range (`<base>_pages_a-b.pdf`) until the user edits it.
- [ ] One output file only.

### Organize
- [ ] One PDF; lazy page thumbnails.
- [ ] Reorder, rotate +90° (added to existing rotation), delete [E2E].
- [ ] Last page cannot be deleted (button disabled).
- [ ] "Khôi phục trang" restores order, rotation and deletions.
- [ ] Output `<base>_organized.pdf`; one copier, so shared resources are not duplicated (`pdf/engine.ts:181-187`).

### Page numbers
- [ ] Range, integer start number, 6 positions, size 8-48 pt, margin 0-72 pt; defaults bottom-center, 12, 24 [E2E range/position].
- [ ] Helvetica digits only; placement respects page rotation and CropBox.
- [ ] Pages outside the range get no number; total page count unchanged.
- [ ] Preview page is clamped to the document; overlay shows only inside the range and is illustrative.
- [ ] Invalid settings show an inline error; output `<base>_numbered.pdf`.

### Images to PDF
- [ ] JPG/PNG only, detected by magic bytes, not name [E2E renamed PNG]; empty and truncated files rejected [E2E].
- [ ] Each image is decoded in the browser before acceptance.
- [ ] Multiple additions, reorder, rotate, delete.
- [ ] One A4 page per image, orientation follows the rotated image, white background, 24 pt margin, contain fit [E2E].
- [ ] JPEG EXIF orientation applied; JPEG metadata stripped before embedding (`pdf/engine.ts:257-259`).
- [ ] Output name from the first image: `<base>_images.pdf`.

### Scan to PDF
- [ ] Camera requests the environment camera, no audio; denied / not found / other errors have distinct messages and file fallback stays [E2E denied].
- [ ] Unsupported `getUserMedia` shows a message.
- [ ] Capture at video resolution as JPEG 0.92; named `scan-<timestamp>.jpg` [E2E mocked].
- [ ] Retake replaces in place [E2E]; "Hủy chụp lại" cancels.
- [ ] Camera tracks stop on "Tắt camera", on processing and on leaving the route [E2E route].
- [ ] Same page layout as images to PDF; default `scan.pdf`.
- [ ] No perspective correction, crop or filters (capability 26 is partial).

### Crop
- [ ] Persistent warning "Crop không phải redaction" [E2E].
- [ ] One PDF; previous/next page; "Chỉ trang N" or all pages with the same ratios [E2E all].
- [ ] Drag box or 4 corners (pointer capture, touch); arrows move 1%, Shift+arrows 5%.
- [ ] Margin inputs 0-99%, 0.1 step; kept area clamped to ≥ 36×36 pt.
- [ ] Only CropBox changes; MediaBox unchanged [E2E]; rotation-aware.
- [ ] "Đặt lại khung" clears; output `<base>_cropped.pdf`.

## 4. QA plan

### 4.1 Fixtures

All generated by script at test time from a fixed seed, never downloaded. Proposed: `e2e/fixtures/` (pdf-lib + pure generators) and `backend/tests/fixtures.py`.

| ID | Fixture | Generator |
|---|---|---|
| F01 | N pages, unique text token and unique size per page (N = 1, 2, 5, 10) | pdf-lib (extend `makePdf`) |
| F02 | Mixed sizes, `/Rotate` 0/90/180/270, offset CropBox/MediaBox | pdf-lib |
| F03 | Large: 250 pages; > 50 MiB with incompressible images | pdf-lib |
| F04 | Damaged: truncated, bad xref, garbage, 0 bytes, wrong extension | byte edits |
| F05 | Encrypted: user password, owner-only, RC4/AES-128/AES-256, permission flags | `qpdf --encrypt` |
| F06 | Blank, near-blank (one dot, page number only), white image, invisible text | pdf-lib |
| F07 | Metadata: Info dict, XMP, custom keys, Unicode | pdf-lib low-level |
| F08 | AcroForm: text, checkbox, radio, dropdown, list, required, defaults, Vietnamese values | pdf-lib |
| F09 | Outlines (nested), link annotations (URI, internal), comments | pdf-lib low-level |
| F10 | Attachments: text, binary, Unicode name, path-like name `../x` | pdf-lib `attach` |
| F11 | Active content: JavaScript, OpenAction, Launch, embedded file, hidden layer, incremental-update history | pdf-lib low-level |
| F12 | Embedded images: DCT, Flate, alpha, CMYK, grayscale, one shared by two pages | script |
| F13 | Color vectors and text (grayscale, invert, compare) | pdf-lib |
| F14 | JPX and JBIG2 image streams | encoder in a test container [A: tool to be chosen] |
| F15 | CJK and Vietnamese text with embedded subset fonts | pdf-lib + fontkit, OFL font committed |
| F16 | Non-embedded standard and non-standard fonts | pdf-lib low-level |
| F17 | Skewed scan (known angles ±1°, ±5°) | rotated text raster |
| F18 | Sensitive-token page: token in text, annotation, metadata, form value, attachment, image | script |
| F19 | Images: PNG, JPEG with EXIF 1-8 and GPS, WebP, BMP, CMYK JPEG, 20 MP | node; WebP via `canvas.toBlob` |
| F20 | TXT (UTF-8/BOM/UTF-16, long lines, CRLF), Markdown (tables, code, images, raw `<script>`), HTML (remote refs), SVG (script, external href) | string templates |
| F21 | DOCX/XLSX/PPTX and legacy DOC/XLS/PPT with known tokens | flat ODF converted by LibreOffice in the backend image; keep a password-protected and a macro variant |
| F22 | Fake camera frame: document quad with known corners | Chromium `--use-file-for-fake-video-capture` [D https://peter.sh/experiments/chromium-command-line-switches/#use-file-for-fake-video-capture] or canvas stream mock |

### 4.2 Output validation

Every produced PDF passes a common gate: `%PDF` header, `qpdf --check` exit 0, opens in pdf.js with the expected page count. Assertions then use a reader independent of the writer (pdf-lib output is checked with qpdf, poppler or pdf.js).

Tools: qpdf 12.4.3 and poppler 26.11.0 (`pdftotext`, `pdfinfo`, `pdffonts`, `pdfimages`, `pdftoppm`, `pdfdetach`) are on this host [M]; veraPDF, LibreOffice and exiftool are not [M]. In CI install `qpdf poppler-utils` [A]; run veraPDF as a container [D https://docs.verapdf.org/install/].

"Render diff" = `pdftoppm` PNG compared pixel-wise with a tolerance.

| # | Capability | Assertion on the real output file (tool) |
|---|---|---|
| 01 | Merge | page count = sum; per-page tokens in selected order (pdftotext) |
| 02 | Split | each mode: file count, names, tokens per file; ZIP entries (unzip) |
| 03 | Organize | token order and `/Rotate` (pdfinfo -l) |
| 04 | Extract | only selected tokens, in order |
| 05 | Remove pages | removed tokens absent from `qpdf --qdf` output, not only unreferenced |
| 06 | Rotate | exact `/Rotate` per page; unselected unchanged |
| 07 | Remove blank | F06: expected pages gone, manual override honoured |
| 08 | Insert blank | count and position; new page has no text and renders white; size matches choice |
| 09 | Reverse | tokens reversed |
| 10 | Alternate/Mix | interleaved token sequence, unequal lengths, reverse option |
| 11 | Compress | smaller or an honest "no gain"; text identical; render diff within tolerance; image DPI (pdfimages -list) |
| 12 | Repair | F04 input fails `qpdf --check`, output passes; text recovered |
| 13 | Optimize | valid, text and render unchanged, size not larger |
| 14 | Grayscale | pdfimages shows gray; rendered pixels have R=G=B; H: same checks for both paths |
| 15 | Deskew | residual angle < 0.5° measured on render |
| 16 | Linearize | `qpdf --check-linearization` |
| 17 | Remove metadata | pdfinfo fields empty, no XMP stream, tokens absent from qdf bytes |
| 18 | Images to PDF | page count, MediaBox, image dimensions (pdfimages -list), EXIF orientation by render, no GPS bytes |
| 19 | Word | tokens present, page count, fonts embedded (pdffonts); Vietnamese diacritics intact |
| 20 | Excel | all sheets' tokens present, no clipped columns |
| 21 | PowerPoint | page count = slide count; tokens |
| 22 | TXT | round trip pdftotext equals input (normalised), including Vietnamese |
| 23 | Markdown | headings, table, code tokens; script not executed |
| 24 | HTML | tokens; zero remote fetches; script not executed |
| 25 | SVG | render diff vs browser raster; no external fetch; script not executed |
| 26 | Scan | corners corrected (render aspect and edges), filter pixel stats, page order, rotation |
| 27-29 | To JPG/PNG/WebP | magic bytes, dimensions = page × DPI, page count in ZIP, pixel sample |
| 30 | To Word | unzip `word/document.xml`, tokens in order; opens in LibreOffice headless |
| 31 | To Excel | table cell values at expected addresses |
| 32 | To PowerPoint | slide count, one image per slide, slide size ratio, opens in LibreOffice |
| 33 | To TXT | equals `pdftotext` token order |
| 34 | PDF/A | veraPDF passes the claimed profile; a failing input is reported, not labelled PDF/A |
| 35 | Extract images | count, format, dimensions equal `pdfimages -list` |
| 36 | To HTML | tokens; no scripts, no remote URLs |
| 37 | Edit | added text/image/shape found (pdftotext, render diff at bbox); rest unchanged |
| 38 | Annotate | annotation subtypes, rects, contents (pdf.js `getAnnotations`) |
| 39 | Watermark | on selected pages only; opacity/position by render |
| 40 | Page numbers | exact string per page, format, position (`pdftotext -bbox`), rotated pages |
| 41 | Crop | CropBox values, MediaBox unchanged (pdfinfo -box) |
| 42 | Resize | MediaBox target size; content scaled, not clipped (render) |
| 43 | Header/Footer | text and bbox per page, tokens like {page}/{total} |
| 44 | Margins | box growth or content shift by exact points |
| 45 | Background | background pixel colour; text still extractable and on top |
| 46 | Hyperlinks | `/Link` annots, URI and rect (pdf.js); unsafe schemes rejected |
| 47 | Metadata | pdfinfo values incl. Unicode |
| 48 | Bookmarks | pdf.js `getOutline` titles, nesting, destinations |
| 49 | Protect | `qpdf --is-encrypted`; opens only with password; wrong password fails; AES-256 (`qpdf --show-encryption`) |
| 50 | Unlock | requires correct password; output not encrypted; content equal |
| 51 | Change password | old fails, new succeeds |
| 52 | Permissions | `qpdf --show-encryption` flags match |
| 53 | Redact | F18: token absent from pdftotext, qdf-decompressed bytes, images (crop render), annotations, metadata, attachments, incremental history |
| 54 | Sanitize | no `/JavaScript /JS /OpenAction /Launch /EmbeddedFile /AA` in qdf output |
| 55 | Sign | image/path on chosen page and rect; UI states it is not a digital signature (`pdfsig` reports none) |
| 56 | Fill | values via pdf.js annotations and in render; Vietnamese appearance streams |
| 57 | Create form | field names, types, rects (pdf.js `getFieldObjects`) |
| 58 | Flatten | no widgets/AcroForm; values visible and extractable |
| 59 | Reset | values equal defaults |
| 60 | Export data | JSON/CSV equals known values; CSV formula injection escaped |
| 61 | Import data | round trip 60→61; unknown/invalid fields reported |
| 62 | Viewer | DOM: page count, navigation, zoom, search hit, text layer; no output file |
| 63 | Compare | identical pair → no differences; one-token and one-pixel change located on the right page |
| 64 | Info | UI values equal pdfinfo/pdffonts |
| 65 | N-up | ceil(N/k) pages; token positions by bbox |
| 66 | Booklet | imposition order for N = 1, 5, 8, 9 (bbox of tokens), blanks padded |
| 67 | Split in half | 2N pages, halves' tokens, rotated pages |
| 68 | Invert | rendered pixel ≈ 255 − original; say in the UI if text becomes raster |
| 69 | Extract attachments | names, byte-equal (`pdfdetach -saveall`); path names sanitised |
| 70 | Add attachments | `pdfdetach -list` and byte equality |
| 71 | Batch | N inputs → N valid outputs; one bad file does not stop the rest |
| 72 | Workflow | output of a chain equals the steps run one by one; invalid chains refused |
| 73 | Local-only | S tools disabled with reason; zero backend requests |
| 74 | PWA/Offline | manifest, service worker under base path, all L tools run offline after first load, update path |
| 75 | Drag and drop | synthetic `DataTransfer` drop on every dropzone; mixed valid/invalid |
| 76 | Clipboard | paste image/PDF event adds files; no clipboard read without a gesture |
| 77 | Undo/Redo | state equality after N undo/redo; output matches the visible state |
| 78 | Live preview | preview vs output render at the same page within tolerance |
| 79 | Favorites | persists across reload; only tool IDs in storage |
| 80 | Recent tools | order and cap; no file names or content in storage |
| 81 | Dark mode | toggle, system preference, persistence, axe contrast in both themes |
| 82 | vi/en | key parity test, `html lang`, no untranslated strings, default vi |
| 83 | ZIP | `unzip -t`, entry names unique and safe, Unicode names, entries valid |
| 84 | Progress/Cancel | progress monotonic; cancel leaves no result, worker/server job ends |
| 85 | Server cleanup | backend temp dir empty after success, error, cancel, timeout and restart |

Server (S/H) operations also need: size/type limit rejection, timeout, concurrent-request refusal, password never logged, and a run inside the container capped at 512 MB / 0.1 CPU.

### 4.3 Responsive matrix

Widths 320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440, 1920 px. Run in one Chromium project by looping `setViewportSize` inside a test (8 routes × 11 widths ran inside an 85 s limit here [M]).

For every route in **three states: empty, files loaded (with a 100+ character unbroken file name), result**: `scrollWidth ≤ innerWidth`; primary action visible; no clipped dialog; menu usable below 1024; targets ≥ 44 px (WCAG 2.2 minimum is 24 px, [D https://www.w3.org/TR/WCAG22/#target-size-minimum]). Add 844×390 landscape and 200% zoom (320 px reflow). Keep screenshot comparison to a few key screens, Linux baselines only.

### 4.4 Accessibility, keyboard, touch

- axe (wcag2a/aa, 21aa, 22aa) on every route in empty, loaded, error, dialog-open and result states, light and dark.
- `html lang` follows the selected language; one `h1`; labelled inputs; errors announced with `role="alert"`; progress announced.
- Keyboard only, per tool: choose file, configure, run, download, reset. Focus visible, no trap, Escape closes dialogs, focus returns to the trigger. In WebKit, Tab-order tests need Alt+Tab semantics taken into account [A].
- Keyboard alternative for every drag: sortable lists, crop resize, signature (type/upload), redaction and annotation rectangles (numeric inputs).
- Touch (mobile project, `hasTouch`): tap targets, touch drag of crop box and sortable items (CDP touch events), drawing signature without page scroll, camera flow. Manual pass on a real iPhone and Android before release: emulation does not cover iOS memory limits or downloads.
- Manual screen reader smoke (NVDA or VoiceOver) per release.

### 4.5 Offline, backend-down, privacy

| Area | Test |
|---|---|
| Privacy | Shared fixture on every local tool test: record `context.on("request")` (includes workers and service worker in Chromium), allow only the app origin's static GETs, `blob:`, `data:`; after files are chosen expect **zero** requests with a body and zero non-asset requests. Also assert no file name or token in any URL, and nothing but preferences in localStorage/IndexedDB/Cache. |
| Lazy chunks | Once the PWA precaches, require strictly zero network requests during local tools. Before that, lazy asset GETs are legitimate, so wait for `networkidle` first. |
| Offline | `context.setOffline(true)` after first load; navigate to **every** local tool and complete one job (today fails, defect 2). |
| Backend down | Build with the backend URL pointing to a closed port; also `route.abort()`, 503, HTML error page, 60 s hang (Render cold start [D https://render.com/docs/free]). Local tools unaffected; S tools show a clear state, retry and cancel; no infinite spinner. |
| No silent upload | For S/H tools, zero backend POSTs until the user confirms; H defaults to local; local-only mode blocks all. A health ping must carry no file data. |
| CSP | E2E runs against the production build with CSP on; fail on `securitypolicyviolation`. |

## 5. CI plan

Current: one `quality` job installs all browsers and runs everything serially (`.github/workflows/ci.yml`); `pages.yml` repeats it and then builds a second time after E2E.

| Job | Contents | Trigger |
|---|---|---|
| `static` | `npm ci`, typecheck, lint, unit | every push |
| `build` | build once with the test base path; upload `dist` | every push |
| `e2e` | needs `build`; matrix = 4 projects × 1-2 shards; container `mcr.microsoft.com/playwright:v1.62.0-noble`; `--shard=i/n --workers=2`; `blob` reporter | every push |
| `e2e-report` | `playwright merge-reports`; upload HTML report and traces | always |
| `backend` | pytest unit + API with the Docker image (LibreOffice, qpdf, veraPDF); path filter `backend/**`; cached layers | backend changes |
| `contract` | frontend against the real container, a few S/H flows | PRs to integration/main |
| `heavy` | large files, 512 MB / 0.1 CPU limits, responsive screenshots, full axe matrix | nightly / manual |

Supporting changes:
- `playwright.config.ts`: `webServer.command` should only preview when CI provides `dist`; read the base URL from one variable.
- Split `e2e/pdf-tools.spec.ts` into one spec per capability group so shards balance and workers do not collide on one file.
- Tags: `@smoke` on all four projects; validation-heavy tests (bytes identical across engines) on chromium only.
- `pages.yml` should depend on the CI result instead of re-running the suite.
- Sharding details [D https://playwright.dev/docs/test-sharding], container [D https://playwright.dev/docs/docker].
- External validators belong in Node helpers that **fail** in CI when a binary is missing, and skip with a message locally.

Locally (≈ 3 GB free RAM): `--workers=2`; never run containers and the full suite together.

## Recommendations for the coordinator

1. Fix mobile overflow on page-numbers and crop (defect 1) and add the loaded-state + long-name responsive test.
2. Decide CSP and backend origin in the shared contracts before Phase 1 (defect 3).
3. Put the PWA precache early, with the offline-navigation test (defect 2).
4. Before splitting work, add shared test infrastructure: fixture generators, `validatePdf()` (qpdf + poppler), and the privacy request fixture. Every capability worker then ships tests against them.
5. Split the E2E spec file and restructure CI (section 5) before parallel Phase 1 worktrees start.
6. Use the Playwright container for WebKit locally and in CI.
7. Fix the loaded-state contrast violations and crop keyboard resize (defects 4-6) with the design-system work.
8. Verify PDF.js decoder/font assets early with F14-F16 (defect 10); capabilities 27-32 and 62 depend on it.
