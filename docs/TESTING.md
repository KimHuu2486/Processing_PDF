# Testing

| Command | What it runs |
|---|---|
| `npm run typecheck` | TypeScript for the app, tooling and E2E |
| `npm run lint` | ESLint, no warnings allowed |
| `npm test` | Vitest unit and component tests (`src/**`) |
| `npm run test:e2e` | Production build, then Playwright on four projects |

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
used by Render and GitHub Pages. A server already on the port is an error unless
`E2E_REUSE_SERVER` is set, so another worktree's build is never tested by accident.

## Operations in real browsers

`npx playwright test -c e2e/operations --project=chromium` runs operations without a tool
screen, through the real runner and worker, on port 4186. Canvas, image codecs and module
loading differ between browsers, and unit tests use a stand-in for all three. CI does not run
this suite yet.

- Specs are `e2e/operations/*.ops.ts`. Refer to added files as `{ $file: name }`.
- `E2E_SKIP_BUILD=1` reuses the last build of the test page.

## Writing a spec

- One `e2e/<tool>.spec.ts` per tool; shell behaviour goes in `shell.spec.ts`.
- Import `test` and `expect` from `./support/test`. Its automatic privacy check fails any test
  that requests something other than app files, sends a body, opens a socket or hits the CSP.
  Only a tool that is meant to upload may set `test.use({ privacy: false })`.
- Navigate with relative URLs (`./#/merge`). `openTool`, `upload` and `expectPdfDownload` are
  in `./support/app`; `expectPdfDownload` also runs `validatePdf`.
- `validatePdf(bytes)` (`./support/validate-pdf`) requires a clean `qpdf --check` and returns
  the page count and per-page text from poppler.
- A new route goes in `./support/states`, which feeds the responsive, accessibility and offline
  specs. They load files, run the tool and cover both themes and both languages.
- Service workers are blocked in all specs except `offline.spec.ts`, which starts its own server. That
  server can switch to another build (`makeNextBuild`) or stop, which stands for a lost connection.
- Fixtures are generated from a seed by `./fixtures`; nothing is downloaded. IDs follow
  `docs/research/qa-baseline.md` section 4.1. F03, F06, F14, F15, F17, F21 and F22 do not exist yet.

Tests under `e2e/support/` and the responsive spec run on the `chromium` project only.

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

The container runs as root, so the copy ends up with root-owned files; add
`&& chown -R <uid>:<gid> /work` to the command to keep it removable.

## CI

`ci.yml` runs `static` (typecheck, lint, unit), `build`, `e2e` (four projects, two shards
each, in the Playwright container, against the uploaded `dist`) and `e2e-report` (one merged
HTML report). `pages.yml` calls it and deploys that same `dist`.
