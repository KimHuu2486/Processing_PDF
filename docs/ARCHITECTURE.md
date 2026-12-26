# Architecture

PDF Tools is a static web app that processes files in the browser. A separate backend covers jobs
that a browser cannot do well. The app works without it: the tools that need it are hidden.

| Part | Code | Deployed as |
|---|---|---|
| Frontend | `src/`, built with Vite | Static files, at any base path |
| Backend | `backend/`, FastAPI | One container, optional |

Reasons for the main choices are in [DECISIONS.md](DECISIONS.md).

## Frontend

| Folder | Content | May import |
|---|---|---|
| `src/ui` | Design system: tokens, primitives, layouts, file list, page grid. Knows nothing about tools, jobs or catalogs | `src/lib` |
| `src/platform` | Messages, tool registry, job runner, worker host, privacy policy, server client | `src/lib` |
| `src/pdf` | PDF helpers shared by operations | `src/platform` types and messages |
| `src/offline` | Service worker, its build step, update and install state | `src/platform` types |
| `src/app` | Routes, header and footer, homepage, privacy page, preferences, dialogs of the whole app | `src/ui`, `src/platform` |
| `src/features/shared` | Pieces that every tool screen uses | all of the above |
| `src/features/<id>` | One tool | all of the above, but no other tool |

### Tools

A tool is a folder. `registry.ts` finds `tool.ts` and the message catalogs, `operations.ts` finds
`*.op.ts`; there is no list to edit. The folder name is the route (`#/merge`) and never changes after
a release. The manifest is part of the first download, so it must not import a PDF engine. The screen,
its messages and the engines load when the tool opens.

### Jobs

```
Tool.tsx ─ useToolJob ─ useJob ─ jobRunner ─┬─ worker: <id>.op.ts ─ src/pdf
                                            └─ privacy policy ─ server.ts
```

- `operation.ts` names an operation and validates its input without loading an engine. `<id>.op.ts`
  does the work.
- Each job has its own worker, so cancelling ends the work at once. An open tool keeps one worker
  prepared, which is why it still works offline.
- An operation gets files as `Blob` references and returns files, warnings and progress. Errors are a
  `JobError` with a code. Texts cross these borders as message keys, never as display text.

### Screens

`App` shows the homepage, a tool, the privacy page or "not found" for the hash route. A tool brings its
own page frame:

| Layout | For | Frame |
|---|---|---|
| Simple | Files, a few settings, one result | `ToolPage` |
| Page grid | Selecting or ordering pages | `PageGridLayout` |
| Editor | Working on the page itself | `EditorLayout` |
| Viewer | Reading a document, without a job or result | `ViewerScreen` in `src/features/viewer` |

Every tool without a file uses `ToolPage`.

`openFiles.ts` hands files from the homepage or a finished tool to the next one in memory.
`holdRoute`, `useToolJob` and `useBatch` ask before edits, a running job or results that were not
downloaded are lost. Several results count as downloaded once each of them or the ZIP was.

### Text and themes

`src/platform/messages` has the shared texts; each tool has its own `messages.vi.ts` and
`messages.en.ts`. TypeScript and tests require the same keys and placeholders in both.
`theme-bootstrap.js` sets the theme before the first paint. It is a separate file because the Content
Security Policy allows no inline script.

### Offline use and updates

`buildPlugin.ts` writes `sw.js` after the build, with the path and SHA-256 of every file in `dist`, except
`licenses/third-party.txt`. That file has the licences of the libraries and is made during the build by
`thirdPartyNotices.ts`.

| Stored | Files | Compressed size |
|---|---|---|
| During the installation, all or nothing | The page, all code, styles, fonts, icons | About 2.1 MB |
| Right after it, continued at the next start if interrupted | Decoders, CMaps and fonts of PDF.js | About 1.9 MB |

- The worker answers only `GET` requests for these files below its own path. Everything else, such as
  requests to the processing server, never passes through it. User files and results are not stored.
- A file is stored only if its hash belongs to the build, so a deployment in progress cannot mix two
  builds. Files that did not change are taken from the previous build.
- A new version waits until all tabs are closed, or until the user accepts it in the line under the
  header. That line does not appear beside a tool. Accepting reloads only that tab.
- Files of the previous build stay while another tab is open, because that tab still loads code from it.
- Cache names contain the path of the app, because apps under different paths can share an origin.

**To remove the service worker,** build with `VITE_SERVICE_WORKER=off` and deploy to the same address.
The `sw.js` of that build replaces the old worker like any update, deletes the stored files and
unregisters itself. Do not just delete `sw.js`: browsers with the old worker would keep the old version.
Keep this build online for as long as visitors may still have the old worker. On one device, clearing
the site data has the same effect.

## Backend

One process with its state in memory and no database. A job is uploaded, runs in a child process
without network access, is polled, downloaded and deleted. One job runs at a time.

- Interface: [API.md](API.md)
- Settings, sandbox and adding a tool: [backend/README.md](../backend/README.md)

`src/platform/server.ts` runs a job in these steps: wait until the server is awake, compare the tool
and the file with `/v1/capabilities`, upload once, ask for the status, download the result. The upload
starts only after the server has answered, because a file must not wait for a sleeping server.

- While the job runs, `wakeLock.ts` keeps the screen on, because phones stop a page when they lock it.
- The token of a job stays in memory and travels in a header.
- Cancelling, closing the page and turning on Local-only mode delete the job. If that request is lost,
  the server ends the job itself once nobody has asked for it for 90 seconds.
- Short failures while waiting are repeated within those 90 seconds. An upload is repeated only when the
  server refused to take the file and the job waits for its turn, as in a run over several files.
- A result can be downloaded only once: if that breaks off, the user has to start again and agree again.
- `serverErrors.ts` has every error code of the server, its text and whether trying again can help. A
  test compares the list with the backend.

## Data flow

1. The user picks, drops or pastes files, or another screen sends them.
2. `useFileAdmission` checks type, size and content one file at a time and asks before large input.
3. The screen keeps `File` objects and settings in component state. Previews are drawn with PDF.js.
4. The job runs in a worker. Several results are packed into a ZIP by another worker job.
5. The result is a `Blob` with an object URL, which is released when the result is replaced or the
   tool closes.

Files and results exist only in the memory of the tab. The cache storage has only files of the app.
`localStorage` has the language, the theme,
Local-only mode, the ids of pinned and recent tools, and saved workflows with the text typed in their
settings. Passwords are never stored.

## Privacy boundary

- `src/platform/server.ts` is the only module that may use the network, apart from the service worker,
  which loads files of the app. ESLint rejects network APIs everywhere else.
- It needs an `UploadGrant`, which only the privacy policy creates. A grant is valid once and only for
  a file the user agreed to in the consent dialog. One question can cover several files. A workflow
  extends the permission to the files that its own steps make of them.
- The Content Security Policy in `index.html` allows connections to the app's own origin. A build with
  `VITE_API_ORIGIN` also allows that origin.
- A build without `VITE_API_ORIGIN` leaves out the tools that need a server and runs hybrid tools in
  the browser. A direct link to a missing tool explains this.
- The app asks the server to wake up when it is opened, and a server tool asks again when the user picks
  a file. These requests say nothing about the user or a file. Local-only mode never contacts the server.
- The consent dialog promises deletion within `MAX_KEPT_MINUTES`. The client refuses a server that
  announces a longer time.
- Local-only mode refuses grants, cancels running uploads, hides tools that need the server, and adds
  a stricter Content Security Policy to the page. Browsers cannot lift a policy, so turning the mode
  off needs a reload. Other open tabs follow when the mode is turned on, not when it is turned off.
- Each E2E test fails if the page requests anything except app files.

## Add a tool screen

The example is a tool with the id `rotate`.

1. **Manifest.** Create `src/features/rotate/tool.ts`. Take id, names, descriptions, aliases and
   category from [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) section 1. Set `multiple` if it takes several
   files.
2. **Operation.** Create `operation.ts` (input type, validation) and `rotate.op.ts` (the work), with
   `rotate.op.test.ts` next to it.
3. **Messages.** Create `messages.vi.ts` and `messages.en.ts` with keys that start with `rotate.`. Use
   the existing `core.` keys for common actions.
4. **Screen.** Create `Tool.tsx` from the example with the same layout:

   | Layout | Example |
   |---|---|
   | Simple, one or several PDFs with the same settings | `page-colors` |
   | Simple, several files in order | `merge` |
   | Simple, images | `images-to-pdf` |
   | Page grid | `organize` |
   | Editor | `crop` |

5. **Tests.** Add `Tool.test.tsx`, `e2e/rotate.spec.ts`, and the route in `e2e/support/states.ts`,
   which adds it to the accessibility, width and offline checks.

Parts of `src/features/shared` to use:

| Part | Purpose |
|---|---|
| `usePdfSource`, `useFileAdmission` | Opening one PDF, or several files |
| `ToolFiles` | File picker, reading progress, rejected files, files sent from another screen |
| `SourceFile`, `ImageList` | The opened PDF, or a list of images |
| `useToolJob`, `JobAction` | Running, cancelling, errors, result, ZIP of several files, next tool |
| `useStepJob`, `StepFiles`, `StepAction` | The same for a tool with a `step.tsx`: one or several files |
| `useOutputName`, `OutputNameField` | Suggested and edited file name |
| `useFieldChecks` | Stops a job while a number field has text that was not accepted |
| `useHistory` | Undo and redo |
| `ServerTool`, `defineServerStep` | The whole screen of a tool that runs only on the server |
| `useToolHeader`, `useFullScreenMenu` | Title, pin and menu of grid and editor screens |

Rules that are easy to miss:

- Pass everything the result depends on to `useToolJob` as `changes`. A finished result disappears
  when one of them changes.
- Set `hasEdits` when the user would have to repeat work, such as reordering or drawing.
- Keep the main button enabled. Say what is missing with `missing`.
- Show lengths in millimetres and convert them with `units.ts`. Font sizes stay in points.
- In component tests, render with `renderUi` and replace `useJob`, `pdfInput` and the previews.
- Look at the screen at 360 and 1280 pixels, in both themes and both languages.

## Several files and workflows

A tool whose settings mean the same for every file describes itself in `step.tsx` with `defineStep`:
its first settings, the settings form, the operation, how settings and a file become the input, the
output name, a short summary, and a check of settings read from a file. Example: `page-colors`.

- `steps.ts` finds every `step.tsx`. The tool screen and the workflows use the same step, so there is
  one form, one validation and one operation. `steps.test.ts` checks the contract of each step.
- `batch.ts` runs the files one after another. Cancelling keeps what is finished, a failed file does
  not stop the others, and a retry runs only what is left.
- Set `multiple` in the manifest. Settings that belong to one file, such as a page selection, are
  hidden while there are several files.
- A tool that joins its files, such as `merge`, has `combine` in its step.
- Tools that need work on single pages have no step, and take one file.
- A step with `place` can only be the first or the last of a workflow, because other tools cannot open a
  file with a password. `unlock` is first and `protect` is last.
- A new password is a `secret` of the step. The workflow asks for it before each run and passes it on in
  the context, never in the settings, because settings are saved and exported.

`features/workflows` keeps workflows in `localStorage` under `pdf-tools.workflows` and exports the same
format. `workflowFile.ts` reads both strictly. Raise its version when the settings of a step change in
a way that `isSettings` would not notice. Entries that cannot be read stay in the storage.

## Add a tool that uses the server

**Server only.** Set `execution: "server"` in the manifest. In `operation.ts`, call
`serverToolOperation` with the id of the tool in [API.md](API.md) and a function that puts the report
into words. `step.tsx` calls `defineServerStep` with the texts and limits, and `Tool.tsx` renders
`ServerTool` with that step. Example: `pdf-to-pdfa`. Every loss that API.md lists belongs either in
`limits`, shown before the upload, or in the warnings of the result.

**Browser with a server option.** Set `execution: "hybrid"` in the manifest and give `useToolJob` an
execution with both operations:

```ts
{ kind: "hybrid", local, server, prefer: (input) => (input.useServer ? "server" : "local") }
```

- Start on the browser path. The server runs only when the user chooses it. Example: `compress`.
- `tool` of a `ServerOperation` can be a function of the input when settings lead to different tools of
  the API.
- The input type is shared. `server` is a `ServerOperation` whose `toRequest` picks the file and the
  options of the API, and whose `toOutput` turns the result into files and warnings.
- Call `serverTransport.prewarm()` when the user chooses the server, and the function it returns when
  they choose the browser again or leave.
- Hide the choice when `serverTransport.isConfigured` is false or Local-only mode is on. The job
  runner enforces both in any case.
- Pass `onUseBrowser` to `JobAction`. It offers the browser while the server is slow to start and
  after a server error.
