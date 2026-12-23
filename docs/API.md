# Backend API

The backend is optional. Tools that run in the browser never contact it. All responses except results are JSON and carry `Cache-Control: no-store`.

## Flow

1. `GET /health` until the service answers.
2. `GET /v1/capabilities` for tools, limits and times.
3. `POST /v1/jobs/{tool}` with the file. Keep `jobId` and `token`.
4. `GET /v1/jobs/{id}` every `pollSeconds`.
5. `GET /v1/jobs/{id}/result` once the status is `succeeded`.
6. `DELETE /v1/jobs/{id}` to cancel or to delete early, also on `pagehide` with `keepalive`.

Requests for a job need `Authorization: Bearer <token>`. Tokens never belong in a URL.

## Routes

### `GET /health`

`{"status": "ok", "version": "0.1.0"}`. Not rate limited.

### `GET /v1/capabilities`

| Field | Meaning |
|---|---|
| `retentionSeconds` | Latest deletion of all files after the upload starts |
| `leaseSeconds` | A queued or running job is cancelled after this time without a poll |
| `pollSeconds` | Recommended polling interval |
| `maxWaiting` | Jobs that can wait behind the running one |
| `tools[]` | One entry per tool |

Each tool has `id`, `capabilities` (feature numbers), `available`, `accepts` (`extension`, `mediaType`), `acceptsPassword`, `maxBytes`, `maxPages` (or `null`), `timeoutSeconds`, `options` (JSON Schema) and `output` (`filename`, `mediaType`). An unavailable tool also has `unavailableReason`, currently always `network-isolation`.

### `POST /v1/jobs/{tool}`

`multipart/form-data` with these parts, each at most once:

| Part | Content |
|---|---|
| `file` | The document. Its name is not used, logged or returned |
| `options` | Optional JSON object, at most 16 KiB. Unknown names are refused |
| `password` | Optional, at most 1 KiB |

Answer `202`:

```json
{"jobId": "32 hex digits", "token": "…", "status": "queued", "position": 0}
```

The queue, the rate limit and the tool are checked before the body is read. Size, file signature and options are checked during and after the upload and fail this request. Checks that need a parser (page count, encryption, archive content) run in the job and appear in its status.

### `GET /v1/jobs/{id}`

```json
{"status": "running", "stage": "processing", "position": 0}
```

- `status`: `queued`, `running`, `succeeded`, `failed` or `cancelled`.
- `stage` while running: `starting`, `checking`, `processing` or `validating`. There are no percentages. Otherwise `null`.
- `position`: 0 for the running job, otherwise the number of jobs ahead. `null` when finished.
- `result` when succeeded: `filename`, `mediaType`, `bytes`, `pages` and the tool's `report`.
- `error` when failed or cancelled: the error object below. The HTTP status of this request is still 200.

### `GET /v1/jobs/{id}/result`

Sends the file once with a generated name. The job is deleted when the download starts, so an interrupted download needs a new job. Before the job has finished the answer is `409 not-ready`; for a failed job it is the job's error with its HTTP status.

### `DELETE /v1/jobs/{id}`

`204` when the processes are stopped and the files are deleted. Repeating it, or using an unknown ID, is also `204`. A wrong token for an existing job is `401`. Not rate limited.

## Errors

```json
{"error": {"code": "too-many-pages", "message": "…", "retryable": false, "details": {"pages": 120, "maxPages": 100}}}
```

`message` is English and for developers. Translate the `code`. `retryable` means that the same request can succeed later.

| HTTP | Codes |
|---|---|
| 400 | `invalid-options`, `invalid-page-range`, `invalid-request` |
| 401 | `invalid-token` |
| 404 | `job-not-found` (also expired), `tool-not-found`, `not-found` |
| 405 | `method-not-allowed` |
| 408 | `upload-timeout` |
| 409 | `not-ready`, `cancelled` |
| 413 | `file-too-large`, `too-many-pages`, `archive-too-large` |
| 415 | `unsupported-type`, `type-mismatch` |
| 422 | `corrupt-file`, `encrypted-pdf`, `wrong-password`, `active-content-blocked`, `no-tables-found`, `validation-failed`, `conversion-failed` |
| 429 | `rate-limited`, `queue-full`, `daily-limit` |
| 500 | `internal-error` |
| 503 | `server-restarting`, `memory-limit`, `tool-unavailable` |
| 504 | `job-timeout` |

All 429 answers, `server-restarting` and `not-ready` have `Retry-After` in seconds. `type-mismatch` means that the content does not fit the file's extension; `unsupported-type` means that the tool does not take this kind of file.

## Data

- Waiting files and results have no name on the disk and are open in the API process only. Tools cannot reach them. The input is deleted when processing ends, the result when its download starts, and everything at the latest after `retentionSeconds`. A restart deletes what is left.
- Logs contain job ID, tool, status, size range, page count, duration, exit code and error code. They never contain file names, options, passwords, addresses or tool output.
- A restart ends all jobs. Their status is then `404 job-not-found`.

## Tools

All four take a PDF of up to 20 MB and 100 pages, accept a password and stop after 60 seconds. Encryption, passwords and permissions of the input are kept, and `report.encrypted` states whether there are any. Except for an unchanged file from `optimize`, a digital signature is no longer valid afterwards.

### `repair` (12)

Rebuilds the file structure and replaces damaged compressed streams by the part that can still be read. The output must reopen without a single complaint, otherwise the job fails with `validation-failed`. A file without any recoverable page is `corrupt-file`.

| Report field | Meaning |
|---|---|
| `damageFound` | Whether anything had to be corrected |
| `pages` | Pages in the output |
| `lostPages` | Pages that the document lists but the file no longer contains |
| `emptyPages` | Page numbers without content. In a damaged file this usually means that the content was lost |
| `damagedPages` | Page numbers whose content is incomplete |
| `damagedStreams` | Damaged streams of any kind, including images and fonts |
| `pageTreeRebuilt` | The page list was unreadable. Pages are in file order, bookmarks and forms are lost, and pages deleted earlier may reappear |
| `signaturesInvalidated` | The input was signed |

Damage inside images or fonts that still decompress is not detected.

### `optimize` (13)

Recompresses streams, packs objects and drops unused resources and objects. Images are not reduced. Page content is compared with the input before the result is accepted. When the result is not smaller, the original file is returned byte for byte.

Report: `changed`, `inputBytes`, `outputBytes`, `inputDamaged`, `signaturesInvalidated`.

### `linearize` (16)

Orders the file so that a viewer can show the first page before the rest has loaded. The file may grow slightly. Report: `inputDamaged`, `signaturesInvalidated`.

`inputDamaged` means that the structure of the input was corrected while reading. Suggest `repair`, which reports losses.

### `sanitize` (54)

Option `removeLinks` (default `false`) also removes links to web and mail addresses.

| `report.removed` | Removed |
|---|---|
| `javascript` | All JavaScript: document, page, annotation, form field and bookmark scripts |
| `actions` | Every action except going to a place in the document, first, previous, next and last page, and `http`, `https` and `mailto` links. Includes launching programs, submitting forms, opening other files and actions on opening |
| `embeddedFiles` | Attachments, attachment annotations, associated files and portfolios |
| `multimedia` | Sound, video, 3D and rich media annotations and actions |
| `xfa` | XFA forms. The ordinary form fields stay |
| `metadata` | Document properties, all XMP metadata and modification dates. The file identifier is renewed unless the file is encrypted |
| `privateData` | Page thumbnails, private application data, hidden page templates and unknown entries in the document catalog |
| `signatures` | Signature values, which include names and certificates |
| `hiddenLayers` | Layers that are off by default, with their text, vector graphics, images, forms and annotations |
| `hiddenAnnotations` | Annotations marked as hidden, except form fields |
| `externalReferences` | References from streams to external files |
| `links` | With `removeLinks` only |

Values are the number of places found. Earlier revisions of the file, unused objects and data after its end are always removed and not counted.

`layersFlattened` means that the document had layers: the visible ones are now ordinary content. `structureRemoved` means that accessibility tags were removed because they could repeat the text of a hidden layer.

**Not removed:** visible content, comments and the names of their authors, form fields and their values, bookmarks, accessibility tags in files without hidden layers, metadata inside images (EXIF), text hidden by colour, size, position or another object, content outside the visible page area, and layers inside Type 3 fonts. Sanitizing does not replace redaction.
