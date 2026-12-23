# Project State

Resume point for the PDF Tools v2 expansion.

## Current phase

Phase 0: repository audit and design.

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
| E2E | Not yet run: Playwright browsers were missing |

## Active workers

Orca Run `run_88250ce04100`. Audit workers share the integration workspace, do not change production source and do not commit.

| Task | Model | Owns |
|---|---|---|
| P0-A Frontend architecture audit | Opus 5.6 | `docs/research/frontend-audit.md` |
| P0-B Design and UX direction | Opus 5.6 | `docs/research/design-direction.md` |
| P0-C Backend and Render feasibility | Opus 5.6 | `docs/research/backend-feasibility.md` |
| P0-D Libraries and licensing | Opus 5.6 | `docs/research/library-licensing.md` |
| P0-E Baseline tests and QA plan | Sonnet 5.6 | `docs/research/qa-baseline.md` |

## Constraints

- The development machine has about 3 GB of free RAM, which limits concurrent builds, browsers and containers.
- Allowed models: `claude-opus-5-6` and `claude-sonnet-5-6` only.

## Next steps

1. Review and reconcile the five reports.
2. Write `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `FEATURE_MATRIX.md` and `DECISIONS.md`.
3. Establish shared contracts on the integration branch, then start Phase 1 workers in separate worktrees.
