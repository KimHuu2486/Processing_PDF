# Project State

Resume point for the PDF Tools v2 expansion.

## Current phase

All 85 capabilities are built; `FEATURE_MATRIX.md` has their status and limits. The findings of the release review are fixed except one that needs a deployment (step 1 below).

## Integration milestones

| Commit | Content | Evidence |
|---|---|---|
| `ec051d6` | Frontend audit, QA baseline, first decisions | Reports in `docs/research/` |
| `27b7741` | Design system and feature matrix | IDs 01-70 each map to one tool |
| `dc4876a` | Library and licence decisions | `docs/DEPENDENCIES.md` |
| `1445e94` | Removed pages no longer stay in the output | 135 of 135 unit tests; coordinator reproduced the leak before the fix and its absence after |
| `6fc0a9e` | Resources used only by removed pages are left out | 186 of 186 unit tests; the coordinator confirmed that a removed page's image is absent from the output |
| `0a3d887` | E2E split per tool, seeded fixtures, PDF validation, privacy guard, parallel CI | E2E on the merged commit: Chromium 91, Firefox 39, mobile 39 pass, 2 skipped. WebKit 39 pass on the worker branch. Workflows have not run on GitHub |
| `2e20c1f` | Platform: vi/en catalogs, tool manifests, per-job workers, Local-only Mode, seven tools ported, `@cantoo/pdf-lib` | 311 of 311 unit tests; E2E: Chromium 81, Firefox 43, mobile 44, WebKit 43 pass, skips only for tests that do not apply to a project |
| `8fdbefa` | Backend core and tools 12, 13, 16, 54 | 218 of 218 backend tests on the host and in the image at 512 MB; smoke run at 0.1 CPU; out-of-memory, timeout and crash probes leave no processes or files; 311 of 311 frontend unit tests. Not run on Render |
| `6111c2f` | Design system in `src/ui`: tokens, primitives, shell, home, file list, page grid, layouts, development gallery | 524 of 524 unit tests, typecheck, lint, build. Gallery browser checks on Chromium only: desktop 16, mobile 15 pass. Not used by the app yet |
| `a0706b4` | Operations without screens: 02, 04-06, 08-10, 17, 39, 40, 42-45, 47, 48, 64-67, 69, 70 | 690 of 690 unit tests, typecheck, lint, build. Rotated and cropped pages with watermark, header, numbering and n-up rendered and inspected. Not run in a browser yet |
| `0fadf73` | Operations without screens: 07, 11, 14, 18, 22, 23, 27-29, 32, 33, 35, 63, 68, plus the SVG drawing helper for 25; local options for 24 in `research/html-to-pdf.md` | 851 of 851 unit tests; E2E without failures: Chromium 81, Firefox 43, mobile 44, WebKit 43; operation tests in browsers: Chromium 13, Firefox 12. PowerPoint files were not opened in PowerPoint or LibreOffice |
| `da0c876` | Operations without screens: 49-53, 56-61 | 1045 unit tests at the merge. An independently built document with ten hidden copies of a marked text showed that notes and bookmarks could keep a copy; fixed with a regression test, and the repeated search of all decoded objects finds nothing |
| `f2ebe89` | New shell, home, search, privacy page, Local-only switch, and the seven existing tools on the design system; `ARCHITECTURE.md` | 1118 unit tests; E2E without failures: Chromium 159, mobile 113, Firefox 74, WebKit 74. Screens inspected on phone and desktop sizes in both themes |
| `138df43` | Backend tools without screens: 11, 15, 19-21, 30, 31, 34, 36 | Host: 400 pass, 31 skipped because they need the image. Image at 512 MB: 431 pass; smoke run at 0.1 CPU and probes pass. Vietnamese Word and Excel files converted through the API: text, styles, lists and tables correct. Charts were missing in the PDF; fixed in the next row |
| `27c3cfb` | Charts in Office conversions, refusal of disguised embedded objects, number columns in PDF to Excel | Branch before the last fix: host 461 pass, image 506 pass, smoke and probes pass. The coordinator's workbook now shows its chart. The coordinator found that a part declared as UTF-7 with spaces around the equals sign skipped the checks; fixed with a regression test and confirmed refused in the image. On `d9080e4` all parts were repeated in the image at 512 MB: 510 pass, smoke run at 0.1 CPU and failure probes pass |
| `c1f38ea` | Screens: 02, 04-10, 39, 40, 42-45, 65-67 | 1152 unit tests; E2E without failures: Chromium 308, mobile 229, Firefox 135, WebKit 135, operations 19 on Chromium. The coordinator rendered a watermark and a two-per-sheet result from the app, with landscape and rotated pages: as in the preview. Open: the background mode of `watermark` once showed the crash screen in an earlier mobile run, cause unknown, not seen again in 150 opens |
| `d86e5ae` | Screens: 11 (browser part), 14, 17, 18, 22-25, 27-29, 32, 33, 35, 47, 48, 63, 64, 68-70 | 1238 unit tests; E2E without failures: Chromium 465, mobile 353, Firefox 202, WebKit 202, operations 19 on Chromium. The coordinator opened a PowerPoint result in LibreOffice and compared a compressed file with its source: no pixel differs at 60 dpi. Not tested: the real print dialog for 24, Microsoft PowerPoint |
| `c275685` | Viewer (62), installable and offline (74) | 1321 unit tests; E2E without failures: Chromium 504, mobile 388, Firefox 231, WebKit 231 (one of them rerun, because the container was read-only), operations 19 on Chromium. With the server switched off after one visit, the coordinator used a tool that had never been opened. Not tested: a real phone, a real installation, real print dialogs |
| `01ea3f9` | Job API client, consent, server screens: 11 (server part), 12, 13, 15, 16, 19-21, 30, 31, 34, 36, 54; `render.yaml`, `DEPLOYMENT.md` | Unit tests pass (1436; seven needed a completed stub after the merge). With the real backend container and the service worker active: 91 pass. E2E without failures: Chromium 506, mobile 390, Firefox 233, WebKit 233. The coordinator converted a Word file through the interface: no upload before the consent. Not tested: Render itself, the number of proxies there, the new CI job |
| `1277aa4` | Screens: 49-53, 55-61, and the shared editor layer | 1564 unit tests; E2E without failures: Chromium 612, mobile 474, Firefox 283, WebKit 282, operations 19 on Chromium; with the real backend container 91. The coordinator redacted a word through the interface in a document with hidden copies: no trace in any decoded object. The crash screen once seen in the background mode of `watermark` did not return in 177 openings under load and 40 repeated offline tests; its cause is unknown. Not tested: real phones, Safari on a device |
| `2318643` | Editing (37, 46) and annotations (38) | 1652 unit tests; E2E: Chromium 649, mobile 503, Firefox 303, WebKit 302 pass. One mobile test showed the crash screen that was seen before. Cause found: Chromium cancels requests when the network of the machine changes, here because containers started (`ERR_NETWORK_CHANGED`), and browsers do not ask again for a script that failed. The page now loads again by itself once. The coordinator replaced a line and marked words in a Vietnamese contract at two sizes |
| `133b914` | Several files at once and workflows (71, 72), shared features 75, 76, 78 and 83, redaction and sanitize leaks closed, recovery after lost requests | 1835 unit tests. Full run on `ea35d8f`: Chromium 846, mobile 537, Firefox 326 pass; operations 37; with the real backend container 96; backend in the image at 512 MB 585. WebKit 323 pass, 2 failed: an empty page after lost requests (fixed) and a crash of the test container with 2 GB (passes with 3 GB). One backend test looked at a process too early (fixed). Failed tests were repeated after the fixes, not the whole run. The coordinator repeated the reviewed leaks: no trace of removed text in fonts, and ten sanitize samples clean |
| `901f856` | Findings of the release review fixed (12 of 13), development tools updated, README, `SECURITY.md` | 1852 unit tests; `npm audit` without findings. On `9e96134`: Chromium 849, mobile 539, WebKit 327 pass; Firefox 327 pass, 1 failed. On `9fbe8d3`: real backend container 100, operations 37, backend in the image at 512 MB 589, smoke run and probes pass. The Firefox failure was a real fault: annotate and edit dropped a tool chosen while the file was read. It is fixed; 144 repeated openings and the affected specs pass in all four browsers. The whole browser run was not repeated after that fix |

## Branches

- Integration branch: `feature/pdf-tools-v2`, created from `main` at `ba0d82b`.
- Nothing is pushed, merged into `main` or deployed without the owner's explicit approval.

## Baseline (`ba0d82b`)

| Check | Result |
|---|---|
| Typecheck | Pass |
| Lint | Pass |
| Unit tests | 90 of 90 pass (19 files) |
| Production build | Pass; largest chunk 860 kB (`toolUtils`) |
| E2E | 57 pass, 3 skipped (Chromium, Firefox and mobile on the host; WebKit in the Playwright container) |

## Active workers

None. Orca Run `run_88250ce04100`; the finished branches `KimHuu2486/v2-*` are merged, except `v2-review-security`, which has no commits of its own.

## Releases

- The removed-page leak fix went to `main` on its own as `8259390` (cherry-picks of `4ff5960` and `3f4493f`) with the owner's approval. A split of a synthetic linked document on the public site left no data of the removed pages. `main` is merged into the integration branch.

## Open questions for the owner

- Project licence: none is present. The chosen dependencies allow MIT or Apache-2.0.

## Constraints

- The development machine has about 3 GB of free RAM, which limits concurrent builds, browsers and containers.
- Run E2E browser projects as separate commands on separate ports (see `TESTING.md`). Running all three together with three workers produced false Firefox failures.
- Allowed models: `claude-opus-5-6` and `claude-sonnet-5-6` only.

## Next steps

1. Before the backend is made public: measure `TRUSTED_PROXY_HOPS` on Render (see `DEPLOYMENT.md`).
2. With the owner: choose a licence, then decide about pushing the branch and releasing it.
3. Not tested so far: Render itself, real phones, Acrobat, Microsoft Office, real print dialogs, the CI jobs on GitHub.
