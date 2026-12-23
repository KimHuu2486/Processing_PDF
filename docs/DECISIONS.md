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
| D9 | `docs/DESIGN_SYSTEM.md` is the design contract: 44 tools in 8 categories, semantic tokens, IBM Plex Sans | It covers IDs 01-70 exactly once and its colour pairs pass WCAG AA by calculation. |
| D10 | PyMuPDF, pdf2docx and Ghostscript are not used | PyMuPDF and Ghostscript are AGPL, pdf2docx needs PyMuPDF, and the PyMuPDF wheel bundles ONNX models. The proofs in `DEPENDENCIES.md` cover their jobs. |
| D11 | `@cantoo/pdf-lib` with `@cantoo/fontkit` replaces `pdf-lib`; Be Vietnam Pro is the font written into PDFs | The original has had no release since 2021 and cannot encrypt. Fonts are embedded with NFC input, `subset: true` and no `features` option, which would turn digits into superscripts. |
| D12 | Protect, Unlock, Change Password and Permissions run in the browser | Proven locally with AES-256, so passwords never leave the device. |
| D13 | Redaction rasterises affected pages and scrubs the document | It removed the secret from text, images and metadata in every check. Affected pages lose selectable text, which the UI must state. |
| D14 | A file is called PDF/A only after veraPDF passes it | pikepdf's own validation is not a compliance verdict. |
| D15 | No continuous 899-second keep-alive; the frontend prewarms the service when a server tool is opened | Render neither allows nor prohibits pinging, but it would use 744 of the 750 free hours shared by the workspace, leave one second before the 900-second cutoff, and no free scheduler checked can hold that interval. |
| D16 | The service uses an asynchronous job API: one running job, two waiting, a polling lease, results deleted after download or 10 minutes | Queue position, real stages and cancellation work even if the proxy hides disconnects. |
| D17 | Every parser runs in an isolated child process with network blocked, and archives are inflated and measured before use | A 330 KB archive that expands to 300 MB caused an out-of-memory kill in the benchmark. |
| D18 | Hybrid tools start on the browser path | The Render Hobby workspace has 5 GB of outbound bandwidth per month, shared by the site and the service. |
