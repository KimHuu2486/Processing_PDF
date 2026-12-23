# Project State

Resume point for the PDF Tools v2 expansion.

## Current phase

Phase 0 is finishing (backend and licensing reports outstanding). Phase 1 foundation work has started on the frontend.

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

Orca Run `run_88250ce04100`.

| Task | Model | Branch or report | Owns |
|---|---|---|---|
| P0-C Backend and Render feasibility | Opus 5.6 | `docs/research/backend-feasibility.md` | Report only |
| P0-D Libraries and licensing | Opus 5.6 | `docs/research/library-licensing.md` | Report only |
| P1 Frontend platform and tool port | Opus 5.6 | `KimHuu2486/v2-platform` | `src/` except page copying, `index.html` |
| P1 Removed-page leak fix | Opus 5.6 | `KimHuu2486/v2-page-copy` | `src/pdf/pageCopy.ts`, its call sites in `src/pdf/engine.ts` |
| P1 Test infrastructure and CI | Sonnet 5.6 | `KimHuu2486/v2-test-infra` | `e2e/`, `playwright.config.ts`, Vite `base`, `.github/`, `docs/TESTING.md` |

Finished: P0-A frontend audit, P0-B design direction, P0-E QA baseline.

## Known defects in the released app

- Split and organize can leave removed pages inside the output when a kept page links to them. Reproduced on `ba0d82b`; the fix is in progress and is written to apply to `main` on its own.

## Constraints

- The development machine has about 3 GB of free RAM, which limits concurrent builds, browsers and containers.
- Allowed models: `claude-opus-5-6` and `claude-sonnet-5-6` only.

## Next steps

1. Review and merge the page-copy fix, then the test infrastructure, then the platform branch.
2. Reconcile the backend and licensing reports; write `ARCHITECTURE.md` and `DEPENDENCIES.md`.
3. Start the backend core worker and the design system and app shell worker.
