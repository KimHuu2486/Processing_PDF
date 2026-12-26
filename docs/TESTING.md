# Testing

| Command | What it runs |
|---|---|
| `npm run typecheck` | TypeScript for the app, tooling and E2E |
| `npm run lint` | ESLint, no warnings allowed |
| `npm test` | Vitest unit and component tests (`src/**`) |
| `npm run test:e2e` | Production build, then Playwright on four projects |
| `npm run test:e2e:server` | The tools that need the server, against the real backend in Docker |

E2E needs `npx playwright install` once, plus `qpdf` and `poppler-utils`. Without the two
PDF tools, tests that validate output are skipped locally and fail in CI (`CI` set).

## E2E settings

| Variable | Default | Effect |
|---|---|---|
| `E2E_PORT` | `4173` | Port of the test server. Give each worktree its own. |
| `E2E_BASE_URL` | `http://127.0.0.1:<port>/` | Where specs navigate, e.g. `.../Processing_PDF/` |
| `E2E_SKIP_BUILD` | unset | Serve the existing `dist/` instead of building |
| `E2E_REUSE_SERVER` | unset | Use a server already listening on the port |

`e2e/support/static-server.ts` serves `dist/` at both `/` and `/Processing_PDF/`, the paths
so that the app works at the root of a site and under a sub-path. A server already on the port is an error unless
`E2E_REUSE_SERVER` is set, so another worktree's build is never tested by accident.

## Tools that need the server

`npm run test:e2e:server` builds the app for a local backend, builds the backend image and starts it
with the memory of the free plan. The first image build downloads LibreOffice and Java.

```
browser ─ app :4189        browser ─ proxy :18330 ─ backend container :4190
```

The proxy gives each test another client address, so the real limits apply per test. With
`server.set("asleep" | "down" | "cut")` it fails like a hosting service does.

| Spec | Content |
|---|---|
| `tools.server.ts` | Every tool with a real conversion; the result is opened and checked |
| `batch.server.ts` | Several files with one consent, waiting for the limit per address (about 30 seconds), workflows |
| `jobs.server.ts` | Consent, sleeping and missing server, full queue, limits, cancelling, lost network, Local-only mode |
| `screens.server.ts` | Widths, accessibility, both themes and languages, keyboard |

- One worker, because the backend runs one job at a time and some tests fill its queue.
- `E2E_BACKEND_IMAGE=<image>` uses an existing image. `E2E_SKIP_BUILD=1` reuses the last app build.
- `E2E_PORT`, `E2E_API_PORT` and `E2E_BACKEND_PORT` change the ports. A changed `E2E_API_PORT` needs a new app build.
  Browsers refuse some ports, such as 4190, so do not use those for `E2E_API_PORT`.
- If a run is killed, stop the container with `docker stop pdf-tools-e2e-4190` (the number is `E2E_BACKEND_PORT`).
- Import `test` from `e2e/server/support`. It fails a test that contacts anything except the app and
  its server, or that puts a job token into an address.

## Operations in real browsers

`npx playwright test -c e2e/operations --project=chromium` runs operations without a tool
screen, through the real runner and worker, on port 4186. Canvas, image codecs and module
loading differ between browsers, and unit tests use a stand-in for all three. CI runs
it in all three browsers.

- Specs are `e2e/operations/*.ops.ts`. Refer to added files as `{ $file: name }`.
- `E2E_SKIP_BUILD=1` reuses the last build of the test page.

## Writing a spec

- One `e2e/<tool>.spec.ts` per tool; shell behaviour goes in `shell.spec.ts`.
- Import `test` and `expect` from `./support/test`. Its automatic privacy check fails any test
  that requests something other than app files, sends a body, opens a socket or hits the CSP.
  Tools that upload are tested in `e2e/server` instead.
- Navigate with relative URLs (`./#/merge`). `openTool`, `upload` and `expectPdfDownload` are
  in `./support/app`; `expectPdfDownload` also runs `validatePdf`.
- `validatePdf(bytes)` (`./support/validate-pdf`) requires a clean `qpdf --check` and returns
  the page count and per-page text from poppler.
- A new route goes in `./support/states`, which feeds the responsive, accessibility and offline
  specs. They load files, run the tool and cover both themes and both languages.
- Service workers are blocked in all specs except `offline.spec.ts`, which starts its own server. That
  server can switch to another build (`makeNextBuild`) or stop, which stands for a lost connection.
- Fixtures are generated from a seed by `./fixtures`; nothing is downloaded.

- `languages.spec.ts` looks for message keys and texts of the other language on every route, and
  `intake.spec.ts` drops and pastes a file on every route. Both take their routes from `./support/states`.
  Text written directly into a screen is found by `src/platform/untranslated.test.ts`.

Tests under `e2e/support/`, and the responsive, languages and intake specs, run on the `chromium`
project only.

## Known failures

Open defects are marked with `test.fail`, so the suite stays green until the fix lands and
then reports "Expected to fail, but passed". Remove the marker or list entry in the same
change as the fix.

There are none at the moment.

## WebKit on unsupported hosts

Use the Playwright container on a copy of the repository. The tag must match the installed
Playwright version.

```sh
docker run --rm --init --memory=2g --shm-size=512m -v <repo-copy>:/work -w /work \
  mcr.microsoft.com/playwright:v1.62.0-noble bash -c \
  'apt-get update && apt-get install -y --no-install-recommends qpdf poppler-utils &&
   CI=1 npx playwright test --project=webkit --workers=2'
```

Give the container at least 3 GB: the offline test opens every tool in one session, and WebKit crashed with 2 GB.

The container runs as root, so the copy ends up with root-owned files; add
`&& chown -R <uid>:<gid> /work` to the command to keep it removable.

## CI

`ci.yml` runs for every push and pull request, and a newer push to a branch cancels the older run.

| Event | Jobs |
|---|---|
| Push that changes only documentation | `changes` |
| Push that changes the web app, the tests or the workflows | `check`, `unit` |
| Push that changes the backend | `backend` |
| Pull request, manual run, or every Monday at 03:00 in Vietnam | All of them |

`.github/scripts/changes.sh` decides what a push changed: on `main` since the last commit that passed,
on a branch since it left `main`. Browsers and the real backend are tried only
in a pull request, a manual run or the weekly run. GitHub turns the schedule off after 60 days without
activity in the repository.

| Job | Content |
|---|---|
| `changes` | Says which parts a push changed |
| `check` | Typecheck, lint, production build |
| `unit` | Unit tests, in two halves |
| `browsers (chromium)` | The app on desktop and phone size |
| `browsers (firefox-webkit)` | The app in the other two browsers |
| `server` | Operations in real browsers, then the server tools against the backend container |
| `backend` | Format, lint, types and `container-tests.sh` |

A failed browser job uploads its report. For a branch without a pull request, start the workflow by hand.
