# Project State

Resume point for the PDF Tools v2 expansion.

## Current phase

Phase 0 is complete. Phase 1 (foundation) and the component part of Phase 2 are in progress.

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

Orca Run `run_88250ce04100`. Each worker has its own worktree and branch `KimHuu2486/<name>`.

| Task | Model | Branch | Owns |
|---|---|---|---|
| Design system components | Opus 5.6 | `v2-design-system` | `src/ui/` and its development gallery |
| Backend core, repair, optimize, linearize, sanitize | Opus 5.6 | `v2-backend-core` | `backend/`, `docker-compose.yml`, `docs/API.md` |
| Page structure and content operations: 02, 04-06, 08-10, 17, 39, 40, 42-45, 47, 48, 64-67, 69, 70 | Opus 5.6 | `v2-ops-pages` | New `*.op.ts` files and helpers in `src/pdf/` |
| Rendering and conversion operations: 07, 11, 14, 18, 22-25, 27-29, 32, 33, 35, 63, 68 | Opus 5.6 | `v2-ops-render` | New `*.op.ts` files, `src/pdf/render.ts` |

## Releases

- The removed-page leak fix went to `main` on its own as `8259390` (cherry-picks of `4ff5960` and `3f4493f`) with the owner's approval. Merge `main` into the integration branch before v2 is released.

## Open questions for the owner

- Project licence: none is present. The chosen dependencies allow MIT or Apache-2.0.

## Constraints

- The development machine has about 3 GB of free RAM, which limits concurrent builds, browsers and containers.
- Run E2E browser projects as separate commands on separate ports (see `TESTING.md`). Running all three together with three workers produced false Firefox failures.
- Allowed models: `claude-opus-5-6` and `claude-sonnet-5-6` only.

## Paused work

Work is paused at the owner's request. On resuming:

- Confirm that the GitHub Pages run `51233319992` for `8259390` succeeded and repeat the split leak check on the public site. Neither has been confirmed.
- `v2-backend-core` is finished at `aca600f` but not merged. Its code has been read; its checks have not been rerun by the coordinator.
- `v2-design-system`, `v2-ops-pages` and `v2-ops-render` were interrupted mid-task. Uncommitted work is in their worktrees. Tell each worker to continue.

## Next steps

1. Merge the design system, then replace the old screens with the new shell and layouts; write `ARCHITECTURE.md`.
2. Merge the backend core. Rewrite `src/platform/server.ts` for the job API (it still assumes one request per job) and add the upload consent dialog.
3. Add Office, compression and conversion tools to the backend as separate modules.
4. Build screens for the Phase 3 operations on the new layouts.
5. Hardening: update Vite, Vitest and ESLint for the development-tool advisories reported by `npm audit`. Production dependencies report none.
