# Backend architecture and Render Free feasibility

Evidence labels: **[M]** measured in local Docker, **[D]** documented by the vendor (URL given), **[A]** assumed.

## 1. Verdict

- One FastAPI/Docker service on Render Free is workable as an optional, best-effort backend. Every server tool except long PDF to Word conversions fits 0.1 CPU / 512 MB with the limits in section 5.
- **Do not run an 899 s keep-alive.** Render does not explicitly prohibit it, but it consumes 744 of the 750 free hours and staff discourage it. Prewarm on user activity instead.
- The tightest quota is **5 GB of outbound bandwidth per month**, shared by the static site and the API: about 250 downloads of 20 MB.
- Render says not to use Free instances for production applications [D]. The UI must present server tools as best effort.

## 2. Render Free facts

| Topic | Value | Source |
|---|---|---|
| CPU / RAM | 0.1 CPU, 512 MB | [D] [compute plans](https://render.com/docs/compute-plans), [pricing](https://render.com/pricing) |
| Instance hours | 750 per workspace per calendar month, **shared by all Free web services**; consumed only while running; no rollover; when exhausted all Free web services are suspended until next month | [D] [free](https://render.com/docs/free) |
| Outbound bandwidth | Hobby 5 GB/month per workspace, static sites and web services combined; $0.15/GB beyond. With no payment method, Free services are suspended for the rest of the month instead | [D] [bandwidth](https://render.com/docs/outbound-bandwidth), [free](https://render.com/docs/free) |
| Build minutes | Hobby 500/month, shared; builder 2 CPU / 8 GB; build limits 120 min and 16 GB disk. With no payment method, builds stop when exhausted and running services continue | [D] [build pipeline](https://render.com/docs/build-pipeline) |
| Docker | Dockerfile build (BuildKit, layer cache) or prebuilt registry image | [D] [docker](https://render.com/docs/docker) |
| HTTP response time | Up to 100 minutes | [D] [Render article](https://render.com/articles/why-does-my-render-app-time-out-after-30-seconds) |
| Spin-down | After 15 minutes without inbound HTTP or WebSocket traffic | [D] [free](https://render.com/docs/free) |
| Cold start | "About one minute"; browsers see a Render loading page | [D] [free](https://render.com/docs/free) |
| Disk | Ephemeral; lost on redeploy, restart and spin-down; no persistent disk | [D] [free](https://render.com/docs/free) |
| Restarts | May happen at any time; single instance only | [D] [free](https://render.com/docs/free) |
| Health checks | TCP probe by default, HTTP path optional. Failing for 15 s stops routing; failing for 60 s restarts the instance | [D] [health checks](https://render.com/docs/health-checks) |
| Outbound traffic | An uncommonly high volume can suspend the service; ports 25, 465 and 587 blocked | [D] [free](https://render.com/docs/free) |
| Static sites | Free, not subject to instance hours, custom headers and rewrites supported; use the shared bandwidth and build minutes. No separate size or file-count limit found in the page | [D] [static sites](https://render.com/docs/static-sites) |
| Cron jobs | No free plan; $1/month minimum | [D] [cron jobs](https://render.com/docs/cronjobs) |

Not found in the documentation: maximum request body size, whether uploads are buffered by the proxy, whether client disconnects reach the app, and the trusted client-IP header. Verify these on the first deployment.

### 2.1 Keep-alive decision

**Is an 899 s scheduler permitted? Neither explicitly permitted nor prohibited.**

- The free-tier page, [terms](https://render.com/terms) and [acceptable use policy](https://render.com/acceptable-use) contain no keep-alive rule. The AUP does prohibit attempts to "bypass, circumvent, or defeat any access or usage restrictions", which Render could apply. The terms let Render suspend for any reason. [D]
- A [Render article](https://render.com/articles/do-render-apps-sleep-or-have-cold-starts) describes round-the-clock pinging neutrally and gives its cost: 720 h in a 30-day month, 744 h in a 31-day month. [D]
- A 2023 forum reply that reads as staff (`al_ps`; the badge is not visible in the archive) says such techniques "will just use up your free hour quota quicker" ([archive](http://web.archive.org/web/20230926132047/https://community.render.com/t/slow-server-response/13392)). [D]
- Search summaries also attribute to staff a statement that falsely keeping a service awake is abuse. The forum host no longer resolves and the thread could not be opened, so this is **unverified**.

**Cost:** 744 h leaves 6 h spare, so any second Free web service in the workspace can suspend both. At 899 s it is about 2,979 pings per 31-day month.

| Scheduler | Can it hit 899 s? | Note |
|---|---|---|
| GitHub Actions | No. Minimum 5 min, but runs can be delayed or dropped, and public-repo schedules stop after 60 days without activity ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)) | [Terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features) exclude activity unrelated to building, testing or deploying the project |
| cron-job.org | Not exactly; per-minute schedules, no punctuality guarantee ([FAQ](https://cron-job.org/en/faq/)) | Closes the connection after 30 s, shorter than a cold start |
| UptimeRobot Free | No; fixed 5 min ([pricing](https://uptimerobot.com/pricing/)) | Third-party account |
| Cloudflare Workers cron | Not exactly; minute granularity ([docs](https://developers.cloudflare.com/workers/configuration/cron-triggers/)) | Extra platform |
| In-app timer calling its own public URL | Yes, while awake [A] | Cannot recover after a restart; same policy concern |

A 899 s period also leaves only 1 s of margin before the 900 s cutoff, so ordinary jitter defeats it.

**Recommended design: user-activity prewarming, no scheduler.**

1. Local tools never contact the backend. Local-only mode disables every step below.
2. Opening a server-tool page sends one `GET /health`. The request carries no file information.
3. Retry with backoff for up to 120 s and show "server is starting, about one minute". Treat CORS or network errors in this window as warming up, because the loading page may lack CORS headers [A].
4. While a server-tool tab is visible and the user has a file selected, ping every 5 minutes, for at most 20 minutes after the last interaction.
5. After 120 s, show the server as unavailable and offer the browser fallback from section 5.

Cost estimate: each isolated visit uses about 0.25 to 0.6 instance hours, so 750 hours covers at least 1,200 such visits.

## 3. Benchmarks

Method: a fresh container per case, `--memory=512m --memory-swap=512m`, no network, tmpfs work directory, synthetic fixtures, one run per case. Host: Ryzen 7 7840HS. "RSS" is the largest single process; "cgroup" includes page cache and tmpfs files.

**Caveat:** 0.1 of this CPU is probably faster than 0.1 of a Render CPU. Page cache was warm. Plan for 2 to 3 times these wall times [A] and repeat the benchmark on the first deployment.

| Case | Wall 1 CPU (s) | Wall 0.1 CPU (s) | RSS (MB) | Cgroup peak at 0.1 (MB) |
|---|---:|---:|---:|---:|
| DOCX to PDF, small | 0.4 | 4.9 | 212 | 99 |
| DOCX to PDF, 20 sections, 8 images, 3.5 MB (28 pages) | 1.7 | 19.9 | 281 | 155 |
| DOCX to PDF, 100 sections, 20 images, 8.8 MB | 4.2 | 48.9 | 346 | 237 (417 at 1 CPU) |
| DOC, 3.7 MB | 2.1 | 18.0 | 270 | 172 (397 at 1 CPU) |
| XLSX, 40 rows | 0.4 | 3.7 | 184 | 44 |
| XLSX, 2,000 x 10 (88 pages) | 0.6 | 6.8 | 210 | 80 |
| XLS, same data | 0.7 | 6.9 | 185 | 76 |
| PPTX, 3 slides | 0.5 | 6.6 | 186 | 74 |
| PPTX, 20 image slides, 8 MB | 2.8 | 34.2 | 296 | 177 |
| PPT, same slides | 2.6 | 30.5 | 257 | 147 |
| Ghostscript compress, 100 text pages | 0.4 | 4.9 | 37 | 31 |
| Ghostscript compress, 8 scans at 200 dpi, 12.1 MB to 9.5 MB | 0.3 | 3.5 | 28 | 41 |
| Ghostscript compress, 6 scans at 300 dpi, 17.9 MB to 1.1 MB | 0.6 | 5.9 | 28 | 19 |
| Ghostscript grayscale, 3 scans | 1.9 | 24.2 | 27 | 17 |
| qpdf linearize, 12 MB | <0.1 | 0.3 | 12 | 17 |
| qpdf optimize, 100 text pages | <0.1 | 0.4 | 10 | 8 |
| qpdf repair, truncated file | <0.1 | 0.1 | 9 | 5 |
| Ghostscript repair, same file | 0.1 | 1.3 | 28 | 16 |
| PDF/A-2b conversion, 10 pages | 0.3 | 1.3 | 28 | 17 |
| PDF/A-2b conversion plus veraPDF check | 3.7 | **55.6** | 127 | 157 |
| PDF to DOCX, pdf2docx, 10 pages | 2.1 | 21.4 | 136 | 149 |
| PDF to DOCX, pdf2docx, 100 pages | 15.8 | **>170, killed near page 76** | 375 (1 CPU) | 336 (479 at 1 CPU) |
| PDF to DOCX, LibreOffice, 10 pages | 1.0 | 11.7 | 244 | 131 |
| PDF to DOCX, LibreOffice, 100 pages | 10.8 | **>170, killed** | **524** (1 CPU) | 442 |
| Table extraction to XLSX, pdfplumber, 10 pages | 1.1 | 11.7 | 62 | 51 |
| Table extraction to XLSX, pdfplumber, 100 pages | 6.3 | 76.1 | 66 | 107 |
| PDF to HTML, poppler, 10 pages | 0.3 | 3.5 | 21 | 9 |
| HTML to PDF, WeasyPrint | 0.9 | 9.6 | 68 | 52 |
| Deskew, one A4 page at 300 dpi (timing only) | 0.8 | 8.6 | 50 | 60 |
| Redact 3,607 matches in 100 pages, PyMuPDF | 3.4 | 38.2 | 61 | 78 |
| Sanitize and encrypt AES-256, 100 pages, pikepdf | not run | 3.5 | 32 | 28 |

RSS is from the 0.1 CPU run unless marked, and the two runs agree within a few MB.

### Failure behaviour [M]

| Input or event | Result |
|---|---|
| Corrupt DOCX | Exit 1 in 4.3 s, no output |
| 330 KB DOCX expanding to 300 MB | **OOM kill** (rc 137) in 12.8 s. Pre-scan is mandatory |
| Truncated PDF | qpdf (rc 3) and Ghostscript both recover 10/10 pages, but the qpdf output still reports damage when reopened. Ghostscript returned 0 despite a drawing error. Exit codes alone are not enough |
| Timeout | Process-group SIGKILL ends LibreOffice; no live process left |
| Client disconnect | The prototype killed the job and removed its directory |
| No init process | Killed `soffice.bin` and helpers stay as zombies under uvicorn. With `docker run --init` none remain |

### Service behaviour at 0.1 CPU, prototype [M]

- Container start to first healthy response: 8.8 s, in addition to Render's own scheduling.
- `/health` during a LibreOffice job: p50 87 ms, max 285 ms; with `nice 19`, p50 73 ms, max 95 ms. The job took 33.6 s and 33.7 s respectively. The health-check deadline is not at risk.
- API plus one 20-slide job peaked at 267 MB. API baseline RSS is 47 MB.

### Fidelity findings [M]

- LibreOffice PDF to DOCX produced 1,140 text boxes and **no body text** from 10 pages. pdf2docx produced 525 real paragraphs. Only pdf2docx gives a usable Word file.
- Vietnamese words survived in PDFs made from DOCX, XLSX and PPTX (text extraction only; layout was not compared visually).
- `/ebook` compression enlarged the 100-page text PDF from 257 KB to 392 KB. Return the original when the result is not smaller.

### Image size [M]

Unpacked layer sizes: Ghostscript/qpdf/poppler 111 MB; LibreOffice headless plus fonts 474 MB; FastAPI, pikepdf, pdfplumber and Office libraries 117 MB; WeasyPrint, pdf2docx and benchmark-only packages 548 MB, partly from pdf2docx pulling in OpenCV; Java runtime 206 MB; veraPDF 18 MB. The complete image is 622 MB compressed. Without WeasyPrint, pdf2docx, Java and veraPDF it is 316 MB.

## 4. Proposed FastAPI architecture

One container, one uvicorn worker, state in memory, no broker. The prototype covered the semaphore, process-group kill, disconnect kill and directory cleanup in a synchronous endpoint. The asynchronous job API below is a proposal and has not been built.

### 4.1 Routes

| Route | Purpose |
|---|---|
| `GET /health` | `{status, version}`; no subprocess, not rate limited |
| `GET /v1/capabilities` | Per tool: `available`, `maxBytes`, `maxPages`, `timeoutSeconds`, accepted types. The frontend reads limits from here |
| `POST /v1/jobs/{tool}` | Multipart: `file`, `options` (JSON), optional `password`. Returns `202 {jobId, token, status, position}` |
| `GET /v1/jobs/{id}` | `{status, stage, position, result?, error?}` with status `queued`, `running`, `succeeded`, `failed` or `cancelled` |
| `GET /v1/jobs/{id}/result` | Streams the file once, then deletes it |
| `DELETE /v1/jobs/{id}` | Cancels and deletes; idempotent |

- Job IDs and tokens are separate 128-bit random values. The token goes in the `Authorization` header, never in the URL.
- A job API fits better than one long request: queue position, real stages and explicit cancellation all work even if the proxy hides disconnects.
- Report stages only. Do not invent percentages for tools that expose none.
- The frontend asks for consent before the first upload, naming the file and the retention time.

### 4.2 Errors

Body: `{"error": {"code", "message", "retryable", "details?"}}`. Codes are kebab-case to match `src/pdf/errors.ts:5`; the frontend translates them.

| HTTP | Codes |
|---|---|
| 400 | `invalid-options`, `invalid-page-range` |
| 401 / 404 | `invalid-token` / `job-not-found` (also expired) |
| 413 | `file-too-large`, `too-many-pages`, `archive-too-large` |
| 415 | `unsupported-type`, `type-mismatch` |
| 422 | `corrupt-file`, `encrypted-pdf`, `wrong-password`, `active-content-blocked`, `no-tables-found`, `validation-failed`, `conversion-failed` |
| 429 | `rate-limited`, `queue-full`, with `Retry-After` |
| 503 / 504 | `server-restarting`, `memory-limit` / `job-timeout` |

### 4.3 Queue and cancellation

- One running job and at most 2 waiting; a fourth submission gets `queue-full`. Reject before reading the body.
- Lease: the client polls every 2 s. No poll for 90 s cancels the job, which covers closed tabs and lost networks. A shorter lease would cancel valid jobs, because browsers can throttle timers in background tabs to about one per minute [A]. Also send a `DELETE` with `keepalive` on `pagehide`.
- An aborted upload deletes its partial file.
- On SIGTERM, stop accepting jobs, kill the running group and delete work directories. Render allows 30 s by default ([docs](https://render.com/docs/deploys)).

### 4.4 Subprocess isolation

Every parser runs in a child process, including Python libraries. The API process never opens an uploaded document.

| Control | Setting | Evidence |
|---|---|---|
| Init | `tini` as PID 1 | [M] zombies without an init |
| Session and kill | New session; `killpg(SIGKILL)` on timeout, cancel or lease expiry | [M] |
| Network | seccomp filter denying `socket()` for AF_INET and AF_INET6 with EACCES, plus `no_new_privs`; needs no privileges | [M] blocks sockets; LibreOffice and WeasyPrint still work. Confirm Render allows seccomp filters |
| Namespaces | Do not depend on `unshare` | [M] refused in default Docker |
| Memory | RSS watchdog over the process group, kill at 400 MB; `oom_score_adj=1000` in children | [A] design. 346 MB was the largest accepted Office case |
| `RLIMIT_AS` | Optional | [M] a small DOCX worked at 900 MB; larger files untested |
| Other rlimits | CPU 60 s, file size 100 MB, core 0, open files 256 | CPU and file-size limits applied in the probe with looser CPU; tune on Render |
| Priority | `nice 19` | [M] lower health latency, no job slowdown |
| Identity | Non-root user, minimal environment, `cwd` and `HOME` inside the job directory | [A] |

### 4.5 Input validation, in order

1. Count bytes while streaming to disk; stop at 20 MB. Do not trust `Content-Length`.
2. Check magic bytes against the tool's accepted types: `%PDF-` within the first 1,024 bytes, OLE header, or ZIP with the expected OOXML parts.
3. ZIP inputs: at most 2,000 entries, no nested archives, no absolute or `..` paths, and at most 100 MB of **actually inflated** bytes, not declared sizes.
4. PDF: page count (100, or the tool's limit) read in a child with a 10 s timeout. Cap pixels per rendered page.
5. Office: reject encrypted files and files with `vbaProject.bin`, OLE macros, ActiveX or embedded OLE objects. Remove external relationships except hyperlinks.
6. Validate the output: it opens, the page count is as expected and it is not empty.

### 4.6 Office and HTML hardening

- Use a new LibreOffice profile per job with `MacroSecurityLevel=3` and `DisableMacrosExecution=true`, in addition to rejecting macros.
- HTML goes to WeasyPrint, which has no JavaScript engine. Use a URL fetcher that allows only `data:` URLs. By default WeasyPrint **did request a remote image**; under the seccomp filter it did not [M].
- LibreOffice made no request for a linked image in either DOCX or HTML, and an auto-run macro did not run. The macro probe did not run even with security lowered, so neither probe proves that a control works. Keep the filter and the rejection rules.

### 4.7 Temporary files

- One `0700` directory per job under a single root. Inputs are deleted when processing ends, results after download, and everything **10 minutes** after creation at the latest.
- Purge the root at startup; sweep every 60 s; delete in `finally` blocks.
- Spin-down also wipes the disk. It is a backstop, not the cleanup mechanism.
- If `/tmp` is memory-backed on Render, files count towards 512 MB. Check this on deployment.

### 4.8 HTTP controls

- **CORS:** exact origins from an environment variable (Render static site, GitHub Pages, localhost in development only). No credentials. Methods `GET, POST, DELETE`; expose `Content-Disposition` and `Retry-After`. CORS is not access control.
- **Rate limits:** in-memory token bucket per client IP: 5 jobs per 10 minutes and 60 polls per minute. Hold the IP in memory only. Add a daily outbound cap of about 150 MB so the API cannot exhaust the shared 5 GB.
- **Headers:** `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, `Referrer-Policy: no-referrer`, and `Content-Disposition: attachment` with a generated name. Disable `/docs` in production.
- **Logging:** job ID, tool, size bucket, page count, duration, exit code and error code only. Turn off access logs. Never log filenames, options, passwords or raw tool stderr, which contains paths.
- **Passwords:** never in argv, environment, URL or logs. Pass them on the child's stdin to pikepdf, or use qpdf `@-` (argument file on stdin) or `--password-file`; both qpdf forms worked [M]. Decrypt first, then give Ghostscript the decrypted file.

## 5. Server tool verdicts

All tools have a 20 MB input limit. Timeouts allow for a Render core slower than the test host.

| # | Tool | Verdict | Page limit | Timeout | Engine and evidence | Fallback |
|---|---|---|---:|---:|---|---|
| 11 | Compress (H) | Feasible | 100 | 120 s | Ghostscript, 3.5 to 5.9 s | Browser image recompression |
| 12 | Repair | Feasible | 100 | 60 s | qpdf, then Ghostscript if the result does not validate | Clear error |
| 13 | Optimize | Feasible | 100 | 60 s | qpdf, 0.4 s | Browser re-save |
| 14 | Grayscale (H) | Tighter limits | 20 | 240 s | About 8 s per scanned page | Browser, preferred default |
| 15 | Deskew | Tighter limits | 10 | 240 s | About 9 s per page | Browser candidate, see section 7 |
| 16 | Linearize | Feasible | 100 | 60 s | qpdf, 0.3 s for 12 MB | None needed |
| 19 | Word to PDF | Tighter limits | 100 output | 180 s | 20 to 49 s; RSS up to 346 MB | Export from the user's Office app |
| 20 | Excel to PDF | Tighter limits | 100 output | 120 s | 7 s for 20,000 cells. Cap cells at 50,000 | Same |
| 21 | PowerPoint to PDF | Tighter limits | 40 slides | 180 s | 34 s for 20 image slides | Same |
| 24 | HTML to PDF (H) | Feasible | 50 output | 90 s | WeasyPrint, 9.6 s; no JavaScript | Browser print |
| 30 | PDF to Word | **Tighter limits; 100 pages not feasible** | 20 | 180 s | pdf2docx, 21 s for 10 pages, over 170 s for 100 | Browser text export |
| 31 | PDF to Excel | Tighter limits | 50 | 180 s | pdfplumber, 0.8 to 1.2 s per page; ruled tables only were tested | CSV or text in the browser |
| 34 | PDF to PDF/A | Tighter limits | 30 | 240 s | Conversion is quick; veraPDF takes most of the 56 s | None. Never claim PDF/A without a veraPDF pass |
| 35 | Extract Images (H) | Feasible [A] | 100 | 90 s | `pdfimages`; not benchmarked | Browser |
| 36 | PDF to HTML | Feasible | 50 | 90 s | `pdftohtml`, 3.5 s for 10 pages | None |
| 49-52 | Protect, unlock, change password, permissions | Feasible | 100 | 60 s | pikepdf/qpdf; encryption with permissions measured at 3.5 s together with sanitize | Browser for 49-51 if a suitable library is approved |
| 53 | Redact | Feasible | 100 | 180 s | PyMuPDF: 3,607 matches removed, 0 left in extracted text. Image and vector redaction untested | Browser: rasterise affected pages, which removes the content |
| 54 | Sanitize | Feasible | 100 | 60 s | pikepdf, 3.5 s; needs hostile-file tests | None |
| 63 | Compare (H) | Browser preferred [A] | n/a | n/a | Not benchmarked | Browser |

## 6. Software used, for the licence review

Licences below are from general knowledge; `library-licensing.md` is authoritative.

| Component | Version | Licence concern |
|---|---|---|
| Ghostscript | 10.05.1 | **AGPL** |
| PyMuPDF (used by pdf2docx) | 2.3 | **AGPL or commercial** |
| pdf2docx | 0.5.13 | Depends on PyMuPDF |
| LibreOffice | 26.8.3.1 | MPL-2.0 |
| poppler-utils | 25.03.0 | GPL |
| qpdf / pikepdf | 12.2.0 / 10.18.5 | Apache-2.0 / MPL-2.0 |
| pdfplumber, openpyxl, FastAPI, WeasyPrint, uvicorn | 0.11.11, 3.1.5, 0.168.4, 70.0, 0.58.0 | Permissive |
| veraPDF / Java runtime | 1.30.4 / Debian default JRE | GPL or MPL / GPL with Classpath Exception |

If AGPL components are rejected: tools 11, 12 (second stage), 14 and 34 lose Ghostscript, and tools 30 and 53 lose PyMuPDF. LibreOffice is not an adequate replacement for tool 30.

## 7. Limits of this evidence

- Nothing ran on Render. CPU speed, disk backing, seccomp support, proxy behaviour and OOM handling there are unverified.
- One run per case with synthetic files. Real documents with complex fonts, charts or forms may be slower or larger.
- Deskew was timed on noise images, so accuracy was not tested. Moving it to the browser looks sensible but was not prototyped.
- Password-protected Office files, image-only PDF to Word and borderless tables were not tested.

## Recommendations for the coordinator

1. Do not build an 899 s keep-alive. Use the prewarming in section 2.1 and keep only one Free web service in the workspace.
2. Do not add a payment method to the Render workspace. Exceeding a quota then suspends services instead of creating charges.
3. Settle the AGPL question first. It decides tools 11, 14, 30, 34 and 53.
4. Treat 5 GB per month as the main capacity limit: cap daily API output and prefer the browser path for every hybrid tool.
5. Adopt the job API with polling, a 90 s lease, one running job and two waiting.
6. Make the inflated-size check, seccomp network filter, RSS watchdog and `tini` release requirements. The zip bomb and zombie problems were both reproduced.
7. Publish per-tool limits through `/v1/capabilities`. Cap PDF to Word at 20 pages and do not use LibreOffice for it.
8. Validate every output, and label PDF/A results only after veraPDF passes.
9. Repeat the section 3 benchmark on the first Render deployment before fixing the limits, and check the open items in section 7.
10. Build deskew and grayscale in the browser if a short prototype confirms quality; they use the most server CPU per page.
