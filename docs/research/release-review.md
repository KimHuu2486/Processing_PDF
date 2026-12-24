# Release review: privacy, robustness, configuration

Scope: promises to the user, input of the frontend, limits of the backend, data loss, updates,
deployment, CI and dependencies. Redaction, sanitizing and Office input are covered by
[security-review.md](security-review.md).

No finding is critical or high. **Reproduced** means seen in Chromium or in the container;
**code** means that it follows from the lines named; **suspected** means not proven.

| # | Severity | Finding | Evidence | Status |
|---|---|---|---|---|
| 1 | Medium | One downloaded file marks all results as saved | Reproduced | Fixed |
| 2 | Medium | Local-only mode does not reach tabs that are already open | Reproduced | Fixed |
| 3 | Medium | The daily transfer limit leaves almost nothing of the monthly quota for the web app | Code, calculation | Fixed |
| 4 | Medium | A few large results stop the server for everybody until midnight UTC | Code | Fixed |
| 5 | Medium | README promises more privacy than the app gives | Code | Fixed |
| 6 | Low | Leaving during a running job does not ask | Reproduced | Fixed |
| 7 | Low | A phone with a locked screen loses its server job | Code; behaviour of phones suspected | Fixed |
| 8 | Low | "Download all" needs a second copy of all results in memory | Code; crash on phones suspected | Fixed |
| 9 | Low | One client can hold all three places of the queue | Reproduced for the blocking, code for the duration | Fixed |
| 10 | Low | All visitors may share one rate limit on Render | Suspected | Open |
| 11 | Low | The build has no licence notices of its JavaScript libraries | Reproduced | Fixed |
| 12 | Low | Nothing announces updates of the backend's libraries and base image | Code | Fixed |
| 13 | Low | Saving a workflow after another tab saved one makes a duplicate | Code | Fixed |

## Medium

### 1. One downloaded file marks all results as saved

- **Place:** `src/features/shared/BatchAction.tsx:157`, `src/features/shared/JobAction.tsx:156`;
  `useBatch.ts:36` and `useToolJob.ts:38` have one flag for all files.
- **See it:** Open three PDFs in Page colors, run it, download one result, go to the home page. Without
  a download the app asks; after one download it leaves at once. "Start over" uses the same flag.
- **Effect:** The other results are lost without a question, after a batch that may have taken long.
- **Fix:** Remember the addresses of the downloaded files, and count the results as saved only when all
  of them were downloaded or the ZIP was.
- **Status:** Fixed. The addresses of downloaded files are kept in `useSavedFiles.ts`.

### 2. Local-only mode does not reach tabs that are already open

- **Place:** `src/platform/policy.ts:82` reads the choice once, at the start.
  `src/app/localOnly.ts:9,25` does not listen for `storage` events, unlike saved workflows and signatures.
- **See it:** Open Repair PDF in tab B. Turn on "Process on this device only" in tab A. Tab B still offers
  the upload and shows the consent dialog. By the same code, an upload running in tab B goes on.
- **Effect:** The user believes that uploads are blocked. Consent is still asked, so nothing leaves
  silently.
- **Fix:** On a `storage` event that turns the mode on, call the same function as the switch.
- **Status:** Fixed. `localOnly.ts` follows the other tab, which also withdraws an open question and deletes
  a running job.

### 3. The daily transfer limit leaves almost nothing of the monthly quota for the web app

- **Place:** `backend/app/settings.py:59`, `docs/DEPLOYMENT.md:66`.
- **See it:** 150 MiB a day are 4.72 GB in 30 days and 4.88 GB in 31, of 5 GB that the web app shares.
  A first visit transfers about 4.2 MB with the files stored for offline use (2.36 MB, then 1.86 MB,
  compressed with gzip). The rest is enough for about 65 first visits in 30 days, fewer in 31.
- **Effect:** On Render, a well used backend can use up the quota of the workspace. According to the
  project's notes on the plan, free services then stop until the next month. Whether that includes the
  static site was not confirmed. GitHub Pages is not affected.
- **Fix:** Lower the default to about 80 MiB, or recommend GitHub Pages for the web app when the backend
  is on Render.
- **Status:** Fixed. The default is 100 MiB a day, about 3.3 GB a month.

### 4. A few large results stop the server for everybody until midnight UTC

- **Place:** `backend/app/settings.py:56,59`; `backend/app/jobs.py:120,289`; `backend/app/sandbox.py:20`.
- **See it:** One address may start 5 jobs in 10 minutes. Eight results of 20 MB use up the 150 MiB, so
  one visitor with a batch of scans needs less than half an hour, processing time aside. A result may
  be as large as 100 MiB. The limit is checked against the real size only after the work, so a job can
  run for minutes and then end with `daily-limit`.
- **Effect:** All server tools refuse everybody for up to a day.
- **Fix:** Add a daily share for each address, for example 50 MiB, next to the common limit.
- **Status:** Fixed. Each address has 40 MiB a day, checked before the upload and again before the work. The
  size of a result is known only after the work, so a job whose result is larger than the rest of the share
  still ends with `daily-limit`. The app says in how many hours the limit ends.

### 5. README promises more privacy than the app gives

- **Place:** `README.md:14-15`, the paragraph and table below it, and `README.md:51-54`.
- **See it:** It says "No uploads", that documents "never leave your device", that no API processes
  documents, and that the browser stores "only" language, theme, mode and tools. The app also stores
  saved workflows with typed text and, on request, images of signatures. A build with a server uploads
  files after consent; the README says so only further down.
- **Effect:** Someone who saves a signature on a shared computer is told by the README that it is not
  stored. The privacy page and the consent dialog are correct in both languages.
- **Fix:** Limit the claims to the browser-only setup and copy the storage list of the privacy page.
  `docs/ARCHITECTURE.md:4` is outdated as well: "no tool uses it yet".
- **Status:** Fixed in the README and `ARCHITECTURE.md`.

## Low

### 6. Leaving during a running job does not ask

- **Place:** `src/features/shared/useToolJob.ts:38`, `src/features/shared/useBatch.ts:36`.
- **See it:** Start Repair PDF, agree, and open the home page while it runs. The page changes without a
  question and the job is deleted. A batch asks only once its first file is finished.
- **Effect:** A wrong tap ends a conversion of up to four minutes. The original file is safe.
- **Fix:** Treat a running job as unsaved work.
- **Status:** Fixed for single jobs and batches.

### 7. A phone with a locked screen loses its server job

- **Place:** `backend/app/settings.py:52` (`lease_seconds` 90), `backend/app/jobs.py:323`. The app does
  not ask for a wake lock.
- **See it:** A job without a status request for 90 seconds is cancelled, while tools may take 240.
  Phones are expected to stop the timers of a page when the screen is locked; not tested on a device.
- **Effect:** The user returns to an error, although it explains the reason, and has to upload again.
- **Fix:** Hold a screen wake lock while a server job runs. A longer lease would block the queue.
- **Status:** Fixed with a wake lock (`wakeLock.ts`) in browsers that have it. It does not help when the
  user locks the phone or changes to another app. Not tested on a phone.

### 8. "Download all" needs a second copy of all results in memory

- **Place:** `src/features/shared/zip.op.ts:10,14,30`.
- **See it:** All parts of the ZIP stay in an array until the end and are then copied into a `Blob`. Ten
  results of 20 MB need about 200 MB for the array on top of the results, and up to as much again while
  the `Blob` is made.
- **Effect:** A phone may close the tab, and with it all results. Suspected, not measured.
- **Fix:** Turn the parts of each file into a `Blob` when it is finished and build the ZIP from those.
- **Status:** Fixed. With ten results of 15 MB in Chromium, making the ZIP needed 291 MB more in the page's
  process before, and 115 to 136 MB after (three runs each). All processes of the browser together: 292 MB
  before, 216 to 250 MB after.

### 9. One client can hold all three places of the queue

- **Place:** `backend/app/jobs.py:124`, `backend/app/settings.py:49,56`.
- **See it:** Three slow uploads from one address made the server answer `queue-full` to the next user. An
  unfinished upload keeps its place for up to 120 seconds, and one address may start five.
- **Effect:** One slow or careless client blocks the server for about two minutes. A 20 MB file also
  needs about 1.4 Mbit/s of upload to arrive in time; below that, trying again cannot help. The error
  text recommends a faster connection or a smaller file.
- **Fix:** Allow each address one unfinished upload.
- **Status:** Fixed. A second upload gets `queue-full`. Several addresses can still fill the queue together.

### 10. All visitors may share one rate limit on Render

- **Place:** `render.yaml:53-54`.
- **See it:** The value is 1. A [report in Render's forum](https://community.render.com/t/what-number-of-proxies-sit-in-front-of-an-express-app-deployed-on-render/35981)
  needed 3 to get the address of the client. If that still holds, 1 selects the address of a proxy.
- **Effect:** Unrelated visitors share 5 jobs in 10 minutes. Step 7 of the first deployment finds this.
- **Fix:** Do not skip that step, and store the measured number in `render.yaml`.
- **Status:** Open. The value is unchanged. `DEPLOYMENT.md` requires measuring it before the address is made
  public.

### 11. The build has no licence notices of its JavaScript libraries

- **Place:** `vite.config.ts:80-82` copies the licences of the three fonts only.
- **See it:** No file in `dist/assets` contains a licence comment. The MIT and Apache-2.0 libraries, such
  as React, pdf-lib and PDF.js, ask for their notice in copies. The fonts and the decoders of PDF.js
  have theirs. `docs/DEPENDENCIES.md` already recommends a notices file.
- **Effect:** None for users; a formal breach by the publisher.
- **Fix:** Generate one file with the licences of the production dependencies during the build.
- **Status:** Fixed. `licenses/third-party.txt` is made during the build and linked in the footer.

### 12. Nothing announces updates of the backend's libraries and base image

- **Place:** `.github/dependabot.yml` has `npm` and `github-actions`, but neither `pip` nor `docker`.
  `backend/Dockerfile:2` uses a moving tag, and deployments are started by hand.
- **Effect:** Fixes for the programs that read files of strangers (qpdf, LibreOffice, Pillow, veraPDF)
  arrive only when someone thinks of it. The sandbox limits the damage.
- **Fix:** Add `pip` and `docker` for `/backend`, and rebuild the image at a fixed interval.
- **Status:** Fixed for updates through Dependabot. The packages that `apt-get` installs in the image are
  still updated only when the image is built again.

### 13. Saving a workflow after another tab saved one makes a duplicate

- **Place:** `src/features/workflows/savedWorkflows.ts:26,61-63`.
- **See it:** Ids are made up whenever the storage is read. After tab B saves something, the workflow open
  in tab A has an id that no longer exists, so saving adds a second one with the same name.
- **Effect:** A confusing copy. Nothing is lost.
- **Fix:** Keep the ids of entries whose content did not change.
- **Status:** Fixed. A workflow that both tabs changed is still saved as a second one.

## Checked without a finding

- **Consent and uploads:** one network module; single-use grants tied to the file; the name of the file is
  not sent; the token travels in a header; consent text and privacy page in both languages match the code,
  including the limit of 10 minutes.
- **Passwords:** kept in component state, left out of saved and exported workflows, passed to the tool on
  standard input. A file name and a password sent to the container did not appear in its logs.
- **Deletion:** the result can be fetched once, then `404`; no job directory stayed; leaving the page sent
  `DELETE`; stopping the container during a job took about a second.
- **Input:** HTML is cleaned and shown in a frame without scripts and with its own policy; SVG is cleaned
  and drawn as a picture; links of documents are limited to safe kinds and shown before they open;
  workflow files are read strictly; form data has limits and refuses XML document types; CSV cells that
  look like formulas are neutralised; attachment and ZIP names have no folders and do not repeat.
- **Backend:** 13 of 13 tools available with 512 MB, 0.1 CPU and no capabilities; limits of size, pages,
  time and memory; other origins get no CORS permission; headers; error texts without internals. A slow
  18 MB upload to a full queue still received `queue-full` in Chromium.
- **Automatic reload:** `ErrorBoundary.tsx` reloads only when code of a page is missing, not twice in a row
  and not while files are on their way. Tools load no further screens while they are used, so it does not
  discard edits.
- **Service worker:** files are checked by hash, old files stay for open tabs, caches are separated by
  path, and the update notice does not appear beside a tool.
- **First load:** about 185 KB of code and styles compressed, without fonts.
- **CI:** read-only by default, write access only in the deployment job, tests before deployment, the tested
  build is the deployed one, backend packages pinned by hash. `npm audit` reports nothing, after an
  update of the development tools that removed 21 advisories.

## Not checked

- Render itself: proxies, speed, suspension, and whether its disk supports files without a name. If it does
  not, waiting documents count against the 512 MB (`backend/app/workspace.py`).
- Real phones, Safari and Firefox, and memory use with 20 MB files and batches.
- An update of a deployed app from one build to the next, and GitHub Pages under its path. Both were read in
  the code only.
- Known vulnerabilities of the Python packages and of the programs in the image, because no tool for that is
  installed. The container used an existing image with the current application code.
- The full test suites, and whether the versions of the GitHub actions still run without warnings.
