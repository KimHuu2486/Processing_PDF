# Security and privacy

PDF Tools opens files from unknown sources, and people trust it with private documents. This page says
what protects both, and what it does not promise.

## What is protected against what

| Risk | Protection | Checked by |
|---|---|---|
| A document leaves the device unnoticed | One module may use the network, and it needs a permission for each file that only the consent dialog gives | ESLint rule; every E2E test fails on a request that is not for the app itself |
| Script inside a document or file name | Content Security Policy without inline or foreign scripts; HTML input is cleaned | `e2e/support/privacy.ts` fails on a policy violation |
| Harmful document in the browser | Each job has its own worker with limits for size and pages, and can be cancelled | Operation tests |
| Harmful document on the server | Child process without network, with limits for time, memory, files and size | `backend/tests/test_isolation.py`, `backend/container-tests.sh probes` |
| One job reads the document of another | One job at a time; waiting files and results have no name on the disk | `backend/tests/test_isolation.py` |
| Macros, embedded objects and links in Office files | Refused or removed before LibreOffice opens a cleaned copy | `backend/tests/test_office.py` |
| Archive that grows when it is unpacked | Measured before use | Backend tests |
| Overload by one visitor | Limits for jobs, requests, unfinished uploads (one) and data sent per day (40 MiB) per address; limits for waiting jobs and data sent per day (100 MiB) for all | `backend/tests/test_api.py`, `test_lifecycle.py` |
| Removed content stays in the result | The finished file is read again and searched; if anything is found, there is no result | `src/features/redact` and `test_sanitize.py` |

The mechanisms are described in [ARCHITECTURE.md](ARCHITECTURE.md#privacy-boundary) and in the
[backend README](../backend/README.md#sandbox).

## Data

| Data | Where | How long |
|---|---|---|
| Files and results in the browser | Memory of the tab | Until the tool or the tab is closed |
| Language, theme, mode, pinned and recent tools, saved workflows with the text typed in their options, files of the app | Browser storage | Until the user deletes them |
| Signatures | Browser storage, only if the user saves them | Until the user deletes them |
| Files sent to the server | Files without a name on the server's disk; the input of a running job in a private folder | Input until the job ends, result until its download starts, everything for at most 10 minutes |
| Network address of a visitor who uses the server | Memory of the server, to count the limits | Until the next day (UTC) or a restart |
| Passwords | Memory only | One job. They are never stored, logged or passed as an argument |

There are no accounts, cookies, advertisements or usage statistics. The log of the server has the job
number, tool, status, size range, page count and duration. It has no file names, addresses, settings or
content. The hosting provider may keep its own access logs.

## Redaction and cleaning

- **Redact** turns pages with marked areas into images and rewrites the fonts of the other pages, so
  that the removed text is not in the file. The size of a black box still shows how long the text was.
- **Sanitize** removes metadata, scripts, attachments, hidden layers and similar data. It does
  not replace redaction: visible text stays.
- **Permissions** of a PDF are a request to the viewer, not protection. Only the password to open a file
  encrypts it against reading.
- **Signatures** are pictures. They do not prove who signed and do not show later changes.

[research/security-review.md](research/security-review.md) lists what these tools handle and what stays
open.

## Limits

- Tools run under the same system user as the service. The separation depends on seccomp, `/proc`
  settings and, where the kernel has it, Landlock. Without seccomp, conversions from
  Office and to PDF/A refuse to work.
- Limits, and the addresses they count by, are kept in memory only and start again with the server. They
  slow abuse down and do not stop an attack from many addresses.
- Behind a proxy, the limits per address work only with the right `TRUSTED_PROXY_HOPS`.
  [DEPLOYMENT.md](DEPLOYMENT.md) says how to measure it.
- Results were not checked with Acrobat.

## Rules for changes

- Use the network only in `src/platform/server.ts`. Code in `src/offline` loads files of the app and
  nothing else.
- Never log a file name, password, setting, address or part of a document.
- Give external programs a list of arguments, never a command line. Passwords go through standard input.
- Keep `network_isolation="required"` for everything that can open an address.
- A fix of a leak needs a test that finds the content in the old result. Search decoded streams, fonts
  and older objects, not only the visible text.
- Keep credentials out of the repository. The frontend has none, and `render.yaml` needs none.

## Reporting a problem

Use **Security → Report a vulnerability** on GitHub if it is offered. Otherwise, open an issue that only
asks for a private contact. Do not attach private documents.
