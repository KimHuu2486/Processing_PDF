# Decisions

| # | Decision | Reason |
|---|---|---|
| D1 | The frontend stays at the repository root; the service is added in `backend/` | Render and GitHub Pages can both deploy from this layout. Moving the frontend adds no capability and rewrites every path. |
| D2 | Hash routes (`#/merge`) stay | Existing links and Pages deep links keep working without redirects. |
| D3 | Vite `base` is `./` | One artifact works on Render at `/` and on Pages under the repository path, so the tested build is the deployed build. |
| D4 | Tools register through a per-feature manifest and operation file | Adding a tool does not edit a shared registry, job union or switch. |
| D5 | Engines, workers and errors return message keys, never display text | Vietnamese and English must both be available, including for an error already on screen. |
| D6 | One module may use the network, and it needs a single-use upload grant | Local-only Mode must be enforced technically, not by hiding buttons. |
| D7 | Page copying goes through one shared module | `copyPages` follows link annotations, which left removed pages recoverable in the output. |
| D8 | WebKit E2E runs in the official Playwright container | The development host lacks WebKit's system libraries. |
