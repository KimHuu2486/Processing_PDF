# Frontend and PDF architecture audit

Scope: `src/`, `e2e/`, configs and workflows at commit `ba0d82b`. Evidence labels: **[M]** measured here, **[C]** read directly in the code, **[D]** documented (URL given), **[A]** assumed.

Baseline **[M]**: app typecheck and lint clean; 19 unit test files, 90 tests pass. The repository's Playwright suite was not run for this report. Browser measurements used the system Chrome, headless, against a scratch build. Firefox, WebKit and physical phones were not tested.

## Summary

- The input side is good: admission, abort handling and render queues are deep modules worth keeping.
- The processing side does not scale to 40 tools: a closed job union, three switches, one output buffer, one global worker slot.
- **Removed pages can stay inside the output file.** Splitting out page 1 of a document whose page 1 links to page 3 produced a "one-page" PDF that still contains page 3's text (B1). Fix this before adding any page tool.
- Keep hash routes. Keep the frontend at the repository root and add `backend/` beside it.

## 1. Module reuse

| Module | Verdict | Reason |
|---|---|---|
| `pdf/engine.ts` | **Replace the shell, keep the bodies** | The interface is `executePdfJob(PdfJob) -> ArrayBuffer` with a closed switch (`engine.ts:400`). Every new tool would edit this file, `types.ts:117` and `validation.ts:79`. Move each body into its feature as an operation. |
| `pdf/geometry.ts`, `imageOrientation.ts`, `imageFormat.ts` | **Keep** | Pure, tested, deep. `calculatePageNumberPlacement` generalises to watermark, header/footer, stamp. `imageFormat` needs WebP and BMP signatures. |
| `pdf/validation.ts` | **Split** | Shared checks stay; per-job cases move into operations. |
| `pdf/errors.ts` | **Extend** | Codes are right; messages are Vietnamese text (B6). |
| `pdf/naming.ts` | **Extend** | Always appends `.pdf` (`naming.ts:32`) and switches on `ToolId`. Needs an extension parameter. |
| `workers/pdfWorkerClient.ts` | **Replace** | Correct for one job, but one slot and a global `cancelPdfJob()` (B5). The terminate-to-cancel approach is right; keep it. |
| `usePdfJob` | **Extend** | The generation guard and URL cleanup are sound. Needs multi-file output, structured errors, its own job handle. |
| `useFileAdmission` | **Keep** | Deepest module in the app: consent before reading, partial acceptance, clear ownership transfer. Change issues to message codes and make `kind` an accept spec. |
| `pdfDocuments`, `usePdfDocument`, `abortable` | **Keep** | Correct destroy-on-abort and load queue. Add a ref-counted cache per file (B8) and asset URLs (B3). |
| `pdfPreview` | **Keep** | Bounded queue, pixel caps, canvas release. Expose the viewport so overlays can map PDF points to pixels. |
| `SortableGrid` | **Extend** | Mouse and touch drag work; keyboard drag is broken (B2) and there is no virtualisation (B9). |
| Dialogs, `Feedback`, `FileDropzone` | **Keep** | Accessible. Replace default strings. `ResultDownload` handles only one PDF. |
| `ToolLayout` | **Deepen** | Shallow: each tool still hand-writes source, options, processing, error and done states. A `PdfToolWorkbench` owning that flow would pass the deletion test 40 times over. |
| `toolRegistry.ts` | **Replace** | Central file, ids duplicated in `pdf/types.ts:1`. |

Unused in production code **[M]**: `OutputFileNameField` (tools hand-roll the same field), `EmptyState`, `getLargeInputWarning`, `moveItem`, `disposePdfWorker`. `bytesLabel` and `formatBytes` duplicate each other.

## 2. Bugs and debt

### High

**B1. Deleted or excluded pages survive in the output [M].** `engine.ts:144`, `engine.ts:184`, `engine.ts:117`.
`copyPages` follows references from annotations. A link to an excluded page copies that whole page as a hidden object.

| Operation on a 4-page fixture (page 1 links to page 3) | Visible pages | Page objects in file | Page text recoverable |
|---|---|---|---|
| Split page 1 | 1 | 3 | 1 **and 3** |
| Organize, page 3 deleted | 3 | 5 | 1, 2, 4 **and 3** |
| Merge the file with itself | 8 | 12 | all, plus duplicates |

Scenario: a user deletes a confidential page from a report with a table of contents and sends the file; the page is still extractable. It also inflates output size.
Prototype **[M]**: dropping direct link annotations that target unselected pages before copying removed page 3's content. It does not cover other reference paths (named actions, `/P`, article beads, structure). Production code should also fail a test when the output holds a page object outside the page tree.

**B2. Keyboard drag gets stuck [M].** `SortableGrid.tsx:86-95`.
dnd-kit listeners are spread on a React Aria `Button`. Space or Enter picks the item up, then arrow, drop and Escape do nothing: React Aria stops key propagation, while dnd-kit listens on the document. Its `role` and `aria-roledescription` are also dropped. The previous/next buttons do work by keyboard. Fix: a native `<button>` with `setActivatorNodeRef`. E2E covers only the buttons.

**B3. Some images and CJK text silently disappear [M].** `pdfDocuments.ts:62`.
`getDocument` gets no `wasmUrl`, `cMapUrl`, `standardFontDataUrl` or `iccUrl`. On a fixture with a JPEG 2000 image and a non-embedded CJK font, the page rendered blank, extracted text was empty and no error was thrown. With the four URLs both rendered and the text was extracted. Today this affects previews; for 27-29, 32, 33, 62, 63 and 68 it would produce wrong output. Ship these `pdfjs-dist` folders as static assets.

**B4. Files accepted at upload are rejected after editing [M].** `toolUtils.ts:17`, `engine.ts:82`.
pdf.js opens owner-password-only PDFs; pdf-lib rejects them. A user can arrange 100 pages and only then see "encrypted". Admission should report encryption, and tools should declare whether they accept it.

### Medium

**B5. One global worker slot [C, partly M].** `pdfWorkerClient.ts:174-194`, `usePdfJob.ts:52,142,153`.
- `cancelPdfJob()` cancels whatever is running, not the caller's job. With Batch or Workflow, resetting one tool kills another's job; a second job gets `busy`.
- Cancelling terminates the worker and nothing warms a new one. Offline with an uncached worker script, the next run failed with "Worker xử lý PDF gặp lỗi" **[M]**; with `max-age=600` it succeeded **[M]**. PWA precaching fixes this.

**B6. Vietnamese text inside engine, worker and errors [M].** About 320 lines in 38 non-test files; 53 are below the UI: `engine.ts` (11), `validation.ts` (26), `errors.ts` (10), `imageFormat.ts` (2), `imageOrientation.ts` (1), `pdf.worker.ts:25`, `pdfWorkerClient.ts:83,118`. More sits in `pdfDocuments.ts:20-71`, `imageItems.ts`, `abortable.ts` and `usePdfJob.ts`. Messages are baked into `Error.message`, so switching language cannot translate an error already shown. `Warnings.tsx:86` hardcodes `vi-VN`; `index.html:2` hardcodes `lang="vi"`. E2E selects by Vietnamese text.

**B7. Structure loss through `copyPages` [M].** Merge, split and organize drop outlines, named destinations, attachments, the AcroForm (field widgets remain but are dead), title and author. Crop and page numbers edit in place and keep all of these. The README discloses this; the UI does not.
Prefer in-place editing where the page set is unchanged; otherwise use one shared copy module that preserves or reports each loss.

**B8. Memory [M, C].**
- Merging two 30 MB files peaked at about 570 MB of sampled heap and buffers, from a 143 MB start that included the test's own input. All sources stay parsed until save.
- The result returns as an `ArrayBuffer` and is copied into a `Blob` (`usePdfJob.ts:103`). Create the `Blob` in the worker.
- Each PDF is read up to three times: admission, thumbnail, engine.
- Once a merge thumbnail has been visible, its whole document stays open until removal (`PdfFileThumbnail.tsx:59-60`). Twenty 40 MB files means about 800 MB of source data in the pdf.js worker **[A]**.

**B9. Large page grids [M].** A 600-page document creates 21,700 DOM nodes; rotating one page took about 300 ms to the next frame on this desktop. Virtualise above roughly 100 pages.

**B10. Main thread ships a second pdf-lib [M].** The `pdf/index.ts` barrel re-exports the engine, and `errors.ts:1` imports pdf-lib.

| `toolUtils` chunk | Raw | Gzip |
|---|---|---|
| Today (pdf.js 426 kB + pdf-lib and its dependencies about 420 kB) | 860 kB | 306 kB |
| Engine removed from the barrel, scratch build | 439 kB | 130 kB |

pdf-lib already lives in the 434 kB worker. Scan and Images also stop needing pdf.js if `makeJobId` and `bytesLabel` leave `toolUtils.ts`.

**B11. Any fragment is treated as a route [M].** `useHashRoute.ts:4`. An in-page link `#section-2` shows "not found" and unmounts the tool; going back does not restore the files. There is no unsaved-work guard on navigation either. Treat only `#/…` as routes and add a guard before the editors land.

**B12. Crop blocks page scrolling on touch [M].** `CropTool.tsx:325`. The whole preview is `touch-none`. On a 390 px viewport a 216 px swipe over the 878 px tall preview scrolled 0 px, and the initial full-page frame cannot move anyway. Limit `touch-none` to the handles, and to the frame once it is smaller than the page. Organize scrolls correctly because only the handle is `touch-none`.

**B13. CSP blocks the planned platform [M].** `index.html:13`. Cross-origin fetch and main-thread WebAssembly are blocked. The backend origin must be added to `connect-src` at build time. WebAssembly works inside network-loaded workers, so engines should run there and `script-src` can stay strict. PDF or HTML previews in `blob:` iframes would also be blocked (`frame-src` falls back to `'self'`) **[C]**.

### Low

| # | Problem | Location |
|---|---|---|
| B14 | "Apply to all" crop fails the whole job if one page is too small, without naming the page **[M]** | `geometry.ts:74`, `CropTool.tsx:193` |
| B15 | Progress reaches 100% before saving: 401 ms of a 603 ms merge. One event per page is unthrottled (602 events) **[M]** | `engine.ts:121-130` |
| B16 | Standard fonts cannot encode Vietnamese (`ạ` throws). Fine for digits, blocks 22, 23, 37-39, 43 without an embedded font **[M]** | `engine.ts:215` |
| B17 | Preview page `1.5` shows a render error (`getPage` rejects non-integers) **[M]**; overlay ignores the margin and preview scale **[C]** | `PageNumbersTool.tsx:309-332` |
| B18 | Arrow keys on a crop corner move the frame instead of resizing; labels say "north-west" in Vietnamese UI **[C]** | `CropTool.tsx:372-385` |
| B19 | Finished jobs can only be discarded, not adjusted and rerun **[C]** | all tools, `status !== "done"` |
| B20 | Object URLs are revoked inside state updaters, which breaks Undo **[C]** | `ImagesToPdfTool.tsx:63`, `ScanToPdfTool.tsx:228` |
| B21 | Pages verifies a build with the default base, then deploys a different build **[C]** | `pages.yml:35-45` |

**Checked and sound:** result URLs are revoked on rerun, reset and unmount; image URLs have clear owners; pdf.js documents are destroyed on abort and unmount; cancel is immediate because it terminates the worker; the camera stops on route change.

## 3. Proposed contracts

These signatures typecheck under `strict`, including the two negative cases **[M]**. A test build confirmed that `import.meta.glob` inside a module worker loads operations per feature as separate chunks when `worker.format` is `"es"`, as it is today **[M]**.

```ts
import type { ComponentType } from "react";

// ---------- platform/messages.ts : the only text that crosses a seam ----------
export type MessageParams = Readonly<Record<string, string | number>>;
export interface Message { key: string; params?: MessageParams } // "core.encrypted", "merge.progress"
export type Localized = Readonly<Record<"vi" | "en", string>>;

export type CoreErrorCode =
  | "cancelled" | "corrupt-pdf" | "encrypted-pdf" | "empty-pdf" | "invalid-input"
  | "unsupported-file" | "too-large" | "out-of-memory" | "local-only"
  | "server-unavailable" | "server-busy" | "timeout" | "internal";
export interface JobErrorInfo {
  code: CoreErrorCode;
  message: Message;           // localized at render time, never in the worker
  file?: string;              // which input failed
  retryable: boolean;
  diagnostic?: string;        // English, for the console only
}

// ---------- platform/job.ts ----------
export interface InputFile { id: string; name: string; blob: Blob }
export interface OutputFile { name: string; mimeType: string; blob: Blob }
export interface JobOutput {
  files: readonly OutputFile[];        // 1 => direct download, >1 => list + ZIP
  warnings?: readonly Message[];       // "forms were dropped", "2 links removed"
}
export interface Progress {
  phase: "queued" | "uploading" | "loading" | "processing" | "saving";
  fraction: number | null;             // null = indeterminate
  message?: Message;
}
export interface OperationContext {
  readonly signal: AbortSignal;
  progress(p: Progress): void;         // throttled by the platform
}

// ---------- platform/operation.ts : the extension seam ----------
declare const inputType: unique symbol;
export interface OperationRef<I> { readonly id: string; readonly [inputType]?: (input: I) => void }
export interface LocalOperation<I> {
  readonly ref: OperationRef<I>;
  validate(input: I): void;            // also called on the main thread before run
  run(input: I, ctx: OperationContext): Promise<JobOutput>;
}
export declare function operationRef<I>(id: string): OperationRef<I>;
export declare function defineOperation<I>(op: LocalOperation<I>): LocalOperation<I>;

// ---------- platform/server.ts : the only module that may touch the network ----------
declare const grantBrand: unique symbol;
/** Unforgeable outside the policy module; single use. */
export interface UploadGrant { readonly [grantBrand]: true; readonly jobId: string }
export interface ServerOperation<I> {
  readonly endpoint: `/v1/${string}`;
  toForm(input: I): { files: readonly InputFile[]; options: Record<string, unknown> };
}
export interface PrivacyPolicy {
  readonly localOnly: boolean;
  /** Asks for consent. Rejects with "local-only" without prompting in Local-only Mode. */
  requestUpload(r: { jobId: string; tool: Localized; files: readonly InputFile[] }): Promise<UploadGrant>;
}
export interface ServerTransport {
  run<I>(op: ServerOperation<I>, input: I, grant: UploadGrant, ctx: OperationContext): Promise<JobOutput>;
}

// ---------- platform/runner.ts ----------
export type Execution<I> =
  | { kind: "local"; local: OperationRef<I> }
  | { kind: "server"; server: ServerOperation<I> }
  | {
      kind: "hybrid"; local: OperationRef<I>; server: ServerOperation<I>;
      /** Advice only: the runner forces "local" in Local-only Mode. */
      prefer(input: I): "local" | "server";
    };
export interface JobHandle {
  readonly id: string;
  readonly result: Promise<JobOutput>;
  cancel(): void;                       // affects this job only
}
export interface JobRunner {
  start<I>(execution: Execution<I>, input: I, onProgress?: (p: Progress) => void): JobHandle;
}

// ---------- platform/tool.ts ----------
export interface ToolManifest {
  readonly id: string;                  // folder name and hash route: "#/merge"
  readonly capabilities: readonly number[]; // e.g. [27, 28, 29]
  readonly category: "organize" | "optimize" | "to-pdf" | "from-pdf" | "edit" | "security" | "forms" | "utilities";
  readonly execution: "local" | "server" | "hybrid"; // drives badges and Local-only filtering
  readonly title: Localized;
  readonly description: Localized;
  readonly icon: ComponentType<{ className?: string }>;
  readonly accept: readonly string[];
  readonly aliases?: readonly string[]; // old route ids
  load(): Promise<{ default: ComponentType }>;
  loadMessages(locale: "vi" | "en"): Promise<Readonly<Record<string, string>>>;
  /** Present when the tool can be a Workflow/Batch step. */
  readonly step?: { execution: Execution<never>; defaults: Record<string, unknown> };
}
```

### How the pieces fit

- **Registry seam.** `import.meta.glob("../features/*/tool.ts", { eager: true })` collects manifests. No central list. A unit test checks unique ids, unique capability numbers and complete `vi`/`en` messages. Manifests must not import pdf-lib or pdf.js.
- **Operation seam.** The worker globs `../features/*/*.op.ts` lazily and looks up `OperationRef.id`. Adding a tool edits no shared file. Opening a tool should preload its operation, or the current "works offline once loaded" behaviour is lost until the PWA exists.
- **Runner.** One worker per job, terminated on cancel. Default concurrency 1; Batch queues. Operations that need a DOM must run on the main thread and check `signal` between pages.
- **ZIP.** A presentation concern: operations return `files`, and the result panel zips on demand. Workflow passes `files` to the next step.
- **Page copying.** One platform module, `copySelectedPages(source, indices, target)`, returning pages plus warnings. It owns B1 and B7 for about ten tools.

### Enforcing Local-only Mode

A UI flag is not enough. Use independent layers:

| Layer | Effect | Evidence |
|---|---|---|
| 1. `UploadGrant` | Transport cannot be called without a grant, and the policy refuses to issue one | Typecheck **[M]** |
| 2. Runner | Server executions reject with `local-only`; hybrid is forced local | Design |
| 3. CSP `<meta>` with `connect-src 'self'` injected before app code | Browser blocks calls to the backend origin. Removing the tag does not lift it, so turning the mode off needs a reload | **[M]** in Chrome, using `'none'` for the injected tag; the existing `'self'` policy blocked cross-origin fetch |
| 4. Lint ban on `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` outside `platform/server.ts` | Covers workers | Needed: see below |
| 5. E2E | Run every tool in Local-only Mode and assert no cross-origin requests | To build |

**Workers are not covered by layer 3.** A network-loaded worker made a cross-origin request that the page's CSP blocked **[M]**; workers take their policy from their own script's response headers ([MDN](https://developer.mozilla.org/es/docs/Web/HTTP/Headers/Content-Security-Policy)). On Render, send a CSP header on worker scripts; GitHub Pages offers no equivalent that I verified. The backend must stay on a separate origin, otherwise `connect-src 'self'` would allow it.

### File ownership

```
src/platform/            platform owner only (contracts, runner, server, policy, i18n, registry)
src/pdf/                 platform owner only (shared PDF modules)
src/components/          design owner only
src/features/<tool>/     exactly one worker
  tool.ts  Tool.tsx  *.op.ts  messages.vi.ts  messages.en.ts  *.test.ts
e2e/<tool>.spec.ts       same worker
package.json, lockfile, index.html, workflows   coordinator only
```

Feature workers never import from another feature. Shared needs go to the platform owner. Split `e2e/pdf-tools.spec.ts` per tool first; it is a guaranteed collision point.

## 4. `frontend/` + `backend/`?

**Recommendation: do not move the frontend. Add `backend/` at the root.**

The move gives symmetry, not capability. Render supports a root directory and build filters per service, and filter paths are relative to the repository root ([Render docs](https://render.com/docs/monorepo-support)), so both layouts deploy independently. The move would rewrite every path while workers run in parallel.

If it is done anyway, do it as one commit before feature work starts. What breaks:

| Item | Change needed |
|---|---|
| `pages.yml`, `ci.yml` | `working-directory: frontend` for each `run`; `cache-dependency-path: frontend/package-lock.json` ([setup-node](https://github.com/actions/setup-node)); artifact path `frontend/dist` (`pages.yml:53`) |
| Dependabot | npm `directory: /frontend` (`dependabot.yml:4`); `github-actions` stays at `/` |
| Playwright, Vite, Vitest, ESLint, tsconfig | Paths are relative, so they work if moved together and run from `frontend/` |
| README | Quick-start commands, `dist` reference |
| Local | Reinstall `node_modules`; stale root `dist/`; open branches conflict |

Needed when `backend/` sits beside the frontend: Dependabot entries for `pip` and `docker` ([options](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)); a path-filtered backend CI job; build filters so backend commits do not redeploy the site; and limits on Vite's file watcher and Tailwind's source scan so neither walks `backend/` **[A]**.

## 5. Routing

**Recommendation: keep hash routes.**

| | Hash | Path |
|---|---|---|
| Existing links (`#/merge`) | Work | Need a redirect shim forever |
| GitHub Pages deep links | Work | Need a `404.html` workaround that still returns HTTP 404 ([discussion](https://github.com/orgs/community/discussions/64096)) |
| Render | Works, no configuration | Works with a `/*` rewrite ([docs](https://render.com/docs/redirects-rewrites)) |
| Base path | Irrelevant to routes | Router must know it |
| Per-tool search indexing | Weak | Better, the only real advantage |

Hash routing also allows `base: "./"`. One such build ran a full merge at both `/` and `/Processing_PDF/` **[M]**, so Pages and Render can ship the same artifact, which removes B21. The current default `/processing-pdf/` would give a blank page on Render unless `VITE_BASE_PATH=/` is set **[C]**. Playwright's `baseURL` and the hardcoded `/processing-pdf/` in `e2e/pdf-tools.spec.ts` must change with it.

If search traffic becomes a goal, generate static landing pages that link to hash routes.

## Recommendations for the coordinator

1. **Fix B1 first**, in a shared `copySelectedPages` module with a "no orphan page objects" test. It is a privacy defect in shipped tools.
2. **Land the platform contracts before any feature worker starts**: registry, operations, runner, messages. Port the seven tools as proof.
3. **Pass the pdf.js asset URLs (B3)** before building any PDF-to-image, text, viewer or compare tool.
4. **Build Local-only Mode into the transport from day one**, with the worker gap covered by lint and E2E.
5. **Freeze strings now:** no user-visible text outside message catalogs; the engine returns codes.
6. **Keep hash routes, switch to `base: "./"`**, and test the artifact that is deployed.
7. **Keep the frontend at the root; add `backend/`.**
8. **Fix keyboard drag (B2) and crop touch scrolling (B12)** before those modules are reused.
9. **Detect encryption at admission (B4)** and let each manifest declare support.
10. **Choose an embedded Vietnamese font (B16)** early; six or more tools depend on it.
11. **Remove the engine from the barrel (B10)**: small change, 176 kB less gzip on the first tool opened.
12. Plan grid virtualisation (B9) and a ref-counted document cache (B8) with the viewer work.
