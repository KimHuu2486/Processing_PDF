# Backend API

The backend is optional. Tools that run in the browser never contact it. All responses except results are JSON and carry `Cache-Control: no-store`.

## Flow

1. `GET /v1/capabilities` until the service answers.
2. Read tools, limits and times from that answer.
3. `POST /v1/jobs/{tool}` with the file. Keep `jobId` and `token`.
4. `GET /v1/jobs/{id}` every `pollSeconds`.
5. `GET /v1/jobs/{id}/result` once the status is `succeeded`.
6. `DELETE /v1/jobs/{id}` to cancel or to delete early, also on `pagehide` with `keepalive`.

Requests for a job need `Authorization: Bearer <token>`. Tokens never belong in a URL.

## Routes

### `GET /health`

`{"status": "ok", "version": "0.1.0"}`. Not rate limited.

For the host and for scripts. A web page must not depend on it: EasyPrivacy, which Brave and many content
blockers use, blocks this address on onrender.com.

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

The queue, the rate limit, the daily limit and the tool are checked before the body is read. Each client address can have one unfinished upload; a second one is refused with `queue-full`. Size, file signature and options are checked during and after the upload and fail this request. Checks that need a parser (page count, encryption, archive content) run in the job and appear in its status.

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
| 422 | `corrupt-file`, `encrypted-pdf`, `wrong-password`, `active-content-blocked`, `no-tables-found`, `no-text-found`, `validation-failed`, `conversion-failed` |
| 429 | `rate-limited`, `queue-full`, `daily-limit` |
| 500 | `internal-error` |
| 503 | `server-restarting`, `memory-limit`, `tool-unavailable` |
| 504 | `job-timeout` |

All 429 answers, `server-restarting` and `not-ready` have `Retry-After` in seconds. `daily-limit` means that the results of this UTC day have reached the shared 100 MiB limit or an optional per-address limit. It also has the seconds in `details.retryAfter`, because a job can end with it: the size of a result is known only after the work. `type-mismatch` means that the content does not fit the file's extension; `unsupported-type` means that the tool does not take this kind of file.

## Data

- Waiting files and results have no name on the disk and are open in the API process only. Tools cannot reach them. The input is deleted when processing ends, the result when its download starts, and everything at the latest after `retentionSeconds`. A restart deletes what is left.
- Logs contain job ID, tool, status, size range, page count, duration, exit code and error code. They never contain file names, options, passwords, addresses or tool output.
- A restart ends all jobs. Their status is then `404 job-not-found`.

## Tools

| Tool | Input | Pages | Seconds |
|---|---|---|---|
| `repair`, `optimize`, `linearize`, `sanitize` | PDF | 100 | 60 |
| `compress` | PDF | 100 | 120 |
| `deskew`, `pdf-to-word`, `pdf-to-pdfa` | PDF | 30 | 240 |
| `pdf-to-excel` | PDF | 50 | 180 |
| `pdf-to-html` | PDF | 50 | 240 |
| `word-to-pdf` | DOCX | 100 | 180 |
| `excel-to-pdf` | XLSX | 100 | 180 |
| `powerpoint-to-pdf` | PPTX | 40 | 180 |

All take up to 20 MB. For Office files the page limit applies to the resulting PDF, so a refusal can come late. Tools with PDF input accept a password.

Tools that return a PDF for a PDF keep encryption, passwords and permissions, except `pdf-to-pdfa`. `repair`, `optimize`, `linearize`, `sanitize` and `compress` state in `report.encrypted` whether there are any. A digital signature is no longer valid afterwards, unless `optimize`, `compress` or `deskew` report `changed: false`: then the file is returned byte for byte.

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

### `compress` (11)

Reduces pictures to the resolution at which they are shown and stores them as JPEG, then does what `optimize` does. Text and drawings stay as they are.

| Option `level` | Resolution | JPEG quality |
|---|---|---|
| `light` | 200 DPI | 85 |
| `balanced` (default) | 150 DPI | 75 |
| `strong` | 100 DPI | 60 |

Pictures in CMYK, with a palette, one bit per pixel or colour key masks, inline images, JPEG 2000 and pictures above 36 million pixels are left alone. So is a picture that would shrink by less than 10 %.

Report: `changed`, `inputBytes`, `outputBytes`, `images` (`found`, `reduced`), `inputDamaged`, `signaturesInvalidated`, `encrypted`.

### `deskew` (15)

Measures the angle of the text lines on every page and turns pages between 0.2 and 10 degrees back. The page is not turned into a picture, and links move along. Corners that turn out of the page are cut off.

Report: `changed`, `signaturesInvalidated` and `pages`, a list of `page`, `angle` (degrees counterclockwise, `null` without clear lines) and `changed`.

### `linearize` (16)

Orders the file so that a viewer can show the first page before the rest has loaded. The file may grow slightly. Report: `inputDamaged`, `signaturesInvalidated`.

`inputDamaged` means that the structure of the input was corrected while reading. Suggest `repair`, which reports losses.

### `sanitize` (54)

Option `removeLinks` (default `false`) also removes links to web and mail addresses.

| `report.removed` | Removed |
|---|---|
| `javascript` | All JavaScript: document, page, annotation, form field and bookmark scripts |
| `actions` | Every action except going to a place in the document, first, previous, next and last page, and `http`, `https` and `mailto` links. Includes launching programs, submitting forms, opening other files, actions on opening and unknown kinds. What counts is where an action is used, not the type it claims |
| `embeddedFiles` | Attachments, attachment annotations, associated files and portfolios |
| `multimedia` | Sound, video, 3D and rich media annotations and actions |
| `xfa` | XFA forms. The ordinary form fields stay |
| `metadata` | Document properties, all XMP metadata and modification dates. The file identifier is renewed unless the file is encrypted |
| `privateData` | Page thumbnails, private application data, hidden page templates and unknown entries in the document catalog |
| `signatures` | Signature values, which include names and certificates |
| `hiddenLayers` | Layers that are not shown when the document is opened at 100%, with their text, vector graphics, images, forms and annotations. Includes layers that only their usage settings for viewing turn off |
| `hiddenAnnotations` | Annotations marked as hidden or as not shown on screen, also if they would be printed. Includes form fields without a visible place, with their values |
| `externalReferences` | References from streams to external files |
| `links` | With `removeLinks` only |

Values are the number of places found. Earlier revisions of the file, unused objects and data after its end are always removed and not counted.

`layersFlattened` means that the document had layers: the visible ones are now ordinary content. `structureRemoved` means that accessibility tags were removed because they could repeat the text of a hidden layer.

**Not removed:** visible content, comments and the names of their authors, visible form fields and their values, bookmarks, accessibility tags in files without hidden layers, metadata inside images (EXIF), text hidden by colour, size, position or another object, content outside the visible page area, and letters of a removed layer in a font that visible text also uses. Sanitizing does not replace redaction.

### `word-to-pdf` (19), `excel-to-pdf` (20), `powerpoint-to-pdf` (21)

Converted by LibreOffice, so the layout can differ from Microsoft Office. Arial, Times New Roman, Courier New, Calibri and Cambria are replaced by free fonts of the same widths. In Vietnamese documents Cambria becomes Liberation Serif, which is a little different in width, because the matching font lacks Vietnamese letters. Other fonts are replaced by a similar one unless the document contains them.

`excel-to-pdf` has the option `fitToWidth` (default `false`), which prints all columns of a sheet on one page width. A workbook may have 50,000 cells.

The older formats DOC, XLS and PPT are refused with `unsupported-type`: their content cannot be checked before LibreOffice opens it. DOCX, XLSX and PPTX files with a password are stored in that old container too and are refused with `type-mismatch`.

Files with macros, ActiveX controls or embedded OLE objects are refused with `active-content-blocked`. This also applies inside embedded workbooks and whatever the object is declared as. Charts and their data are accepted. Everything that refers to something outside of the file is removed before the conversion, and `report.removed` counts it:

| `report.removed` | Removed |
|---|---|
| `externalReferences` | Linked pictures, files, templates and data connections, and other documents that Word would insert. Links to web and mail addresses stay |
| `fields` | Word fields that load or run something. The text saved in the document stays |
| `formulas` | Excel formulas that load or run something, such as DDE and `WEBSERVICE`. The saved value stays |
| `equations` | Equations, which are not drawn. Those with a saved picture are shown and not counted |
| `charts` | Charts of the types that Office 2016 added, such as waterfall, funnel and treemap. Word leaves them out or shows the saved replacement; Excel and PowerPoint can show the title with a note instead. Other charts are drawn |
| `smartArt` | SmartArt saved without its drawing, which can be missing. SmartArt saved by Office normally has one and is shown |

Pictures, shapes, text boxes, headers and footers are drawn. Pictures that a workbook stores under a name ending in `.bin` are not, because such parts cannot be checked.

### `pdf-to-word` (30)

Builds an editable approximation, not a copy. A PDF contains no paragraphs or tables, so they are derived from positions and sizes.

- Kept: reading order including columns, paragraphs, headings by size, bold, italic, size and colour of text, lists with bullets, tables with drawn lines, pictures.
- Lost: exact positions, columns (they follow one another), fonts (replaced by Times New Roman, Arial or Courier New), tables without lines, merged cells, formatting inside tables, drawings, headers and footers as such, links, notes, form fields and turned text.

There is no text recognition. A file without any text is refused with `no-text-found`; single pages without text stay as pictures.

Report: `pages`, `tables`, `pictures`, `pagesWithoutText` (page numbers) and `unreadableCharacters`, which the PDF does not map to text.

### `pdf-to-excel` (31)

One sheet for every table with drawn lines. Without any the job fails with `no-tables-found`. Numbers become numbers only where there is one way to read them. `1,234` and `1.234` mean different numbers in different countries, so the other values of the column decide:

- If they show the separator, all values are read with it: next to `5.000.000` or `2,5`, `450.000` is 450000.
- If nothing shows it, or two values disagree, the whole column stays text.
- A column with other figures that are no plain number, such as dates and codes with leading zeros, stays text as a whole.

Headings and words do not affect the numbers below them. Text that starts like a formula stays text.

Report: `pages`, `tables`.

### `pdf-to-html` (36)

One HTML file with the text at its place, table lines and pictures. It contains no scripts and loads nothing. Fonts are replaced, drawings are lost, and pages do not adapt to narrow screens.

Report: `pages`, `pictures`, `pagesWithoutText`.

### `pdf-to-pdfa` (34)

Converts to PDF/A-2b and returns the file only after veraPDF has confirmed it. Otherwise the job fails with `validation-failed`, and `details` has `standard` and `rules`, the numbers of the failed rules. The most frequent reason is a font that is not embedded (`6.2.11.4.1-1`).

With the option `asPictures` (default `false`) every page becomes a picture at 150 DPI. This also works for files that fail otherwise, but the text can no longer be searched or copied. Offer it after a failure.

The standard forbids encryption, so passwords and restrictions are removed.

Report: `standard`, `asPictures`, `pages`, `inputDamaged`, `signaturesInvalidated`, `encryptionRemoved`.
