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
| Frontend platform, port of the seven tools, then the `@cantoo/pdf-lib` migration | Opus 5.6 | `v2-platform` | `src/` except page copying and `src/ui/`, `index.html`, npm files for the migration |
| Design system components | Opus 5.6 | `v2-design-system` | `src/ui/` and its development gallery |
| Backend core, repair, optimize, linearize, sanitize | Opus 5.6 | `v2-backend-core` | `backend/`, `docker-compose.yml`, `docs/API.md` |

## Known defects in the released app

- Split and organize can leave removed pages, or images used only by them, inside the output. Fixed on the integration branch by `4ff5960` and `3f4493f`, which also apply to `main` on their own. Not released.

## Open questions for the owner

- Project licence: none is present. The chosen dependencies allow MIT or Apache-2.0.
- Whether to release the page leak fix to `main` ahead of v2.

## Constraints

- The development machine has about 3 GB of free RAM, which limits concurrent builds, browsers and containers.
- Run E2E browser projects as separate commands on separate ports (see `TESTING.md`). Running all three together with three workers produced false Firefox failures.
- Allowed models: `claude-opus-5-6` and `claude-sonnet-5-6` only.

## Next steps

1. Merge the platform branch, then the design system components.
2. Replace the old screens with the new shell and layouts; write `ARCHITECTURE.md`.
3. After the backend core is merged, add the Office, compression and conversion tools as separate modules.
4. Start the Phase 3 local tool workers on the merged platform.
5. Hardening: update Vite, Vitest and ESLint for the development-tool advisories reported by `npm audit`. Production dependencies report none.
