# PDF Tools

Web app with 85 PDF capabilities (`docs/FEATURE_MATRIX.md`). It works in the browser; an optional
backend converts what a browser cannot.

## Commands

| Command | Use |
|---|---|
| `npm run dev` | Development server |
| `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` | Run all four before a commit |
| `E2E_PORT=4300 npx playwright test --project=chromium e2e/merge.spec.ts` | One spec |
| `npm run test:e2e:server` | Tools with the real backend, needs Docker |
| `backend/check.sh`, `backend/container-tests.sh` | Backend checks, on the host and in the image |

Projects are `chromium`, `mobile`, `firefox` and `webkit`. `docs/TESTING.md` explains WebKit in Docker.

## Where things are

| Path | Content |
|---|---|
| `src/features/<id>` | One tool: `tool.ts`, `operation.ts`, `<id>.op.ts`, `Tool.tsx`, `messages.*.ts`, optional `step.tsx` |
| `src/features/shared` | Files, jobs, batch, results, page grid |
| `src/platform` | Registry, jobs, messages, privacy policy, server client |
| `src/pdf` | PDF helpers for operations |
| `src/ui` | Design system |
| `backend/app/tools` | One module per server tool |

Read `docs/ARCHITECTURE.md` before adding a tool, `docs/DESIGN_SYSTEM.md` before changing a screen and
`docs/SECURITY.md` before touching uploads, redaction or the backend.

## Rules

- Everything is free for users: no paid services, accounts, advertisements, tracking, AI or OCR.
- Prefer the browser. A file is uploaded only after the user agreed, and the browser tools must work
  while the backend is down.
- Only `src/platform/server.ts` uses the network. Do not add exceptions to the lint rule for features.
- Tools do not import each other. Shared code goes to `src/features/shared` or `src/pdf`.
- Folder names of tools are public addresses. Never rename them.
- Copy pages with `src/pdf`, never with `copyPages` directly, which keeps removed pages in the file.
- Embed fonts with NFC text and `subset: true`.
- Call a file PDF/A only after veraPDF has passed it.
- Every text exists in Vietnamese and English, in plain words. No technical terms, emoji, gradients or
  promotional language in the interface. The signature is exactly "By KimHuu".
- Every screen works from 320 to 1920 pixels, in both themes, and with the keyboard.
- Limits are 20 MB per file and 100 pages, with one heavy job at a time.
- Set a capability to "Verified" in the matrix only with evidence. Write limits down.
- Never log or commit file names, passwords, documents or credentials.

## Git

Use Conventional Commits with one topic each. Pushing to `main` deploys to GitHub Pages, so push only
when the owner asks.
