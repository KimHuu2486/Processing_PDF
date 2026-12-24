# PDF Tools backend

Optional service for PDF tools that need more than a browser. One FastAPI process, state in memory, no database. Every document is parsed in a child process with reduced rights and no network.

The HTTP interface is described in [docs/API.md](../docs/API.md).

## Run

```sh
docker compose up --build          # from the repository root, http://localhost:8000
PDF_TOOLS_PORT=18310 docker compose up --build
```

## Develop

Linux only: the sandbox uses `/proc`, process groups and seccomp.

```sh
uv venv --python 3.13 .venv
uv pip install --require-hashes -r requirements.txt -r requirements-dev.txt
./check.sh                         # format, lint, types and tests
./container-tests.sh               # the same tests in 512 MB containers, plus smoke tests
PDF_TOOLS_ENVIRONMENT=development .venv/bin/python -m app
```

After a change in `requirements.in` or `requirements-dev.in`, run the command at the top of the matching `.txt` file. It keeps the hashes.

## Settings

Names are prefixed with `PDF_TOOLS_`. An unknown or invalid name stops the start.

| Setting | Default | Meaning |
|---|---|---|
| `ENVIRONMENT` | `production` | `development` enables `/docs` and localhost origins |
| `ALLOWED_ORIGINS` | empty | Comma-separated exact origins, for example `https://a.example` |
| `TRUSTED_PROXY_HOPS` | 0 | Number of proxies that append to `X-Forwarded-For`. With 0 the header is ignored, so all clients behind a proxy share one rate limit |
| `WORK_DIR` | `/tmp/pdf-tools-jobs` | Dedicated directory for job files |
| `RETENTION_SECONDS` | 600 | Latest deletion after the upload starts, at most 600 |
| `SWEEP_SECONDS` | 60 | Interval of the search for leftover directories |
| `MAX_STORED_BYTES` | 100 MiB | Results waiting for download before new jobs are refused |
| `MAX_UPLOAD_BYTES` | 20 MiB | Upper bound for every tool |
| `UPLOAD_TIMEOUT_SECONDS` | 120 | Time for the complete upload |
| `MAX_WAITING` | 2 | Jobs that may wait behind the running one |
| `LEASE_SECONDS` | 90 | Time without a poll after which a job is cancelled |
| `INSPECT_TIMEOUT_SECONDS` | 10 | Time for reading the page count |
| `MEMORY_LIMIT_BYTES` | 400 MiB | Resident memory of a tool and its child processes |
| `JOBS_PER_WINDOW`, `JOB_WINDOW_SECONDS` | 5, 150 | Five jobs per address, one slot restored every 30 seconds |
| `POLLS_PER_MINUTE` | 60 | Status and result requests per client address |
| `DAILY_OUTBOUND_BYTES` | 100 MiB | Result bytes per UTC day for all clients together. Starts again after a restart |
| `CLIENT_DAILY_OUTBOUND_BYTES` | unset | Optional lower limit per address. By default only the shared budget applies |

`HOST` is `0.0.0.0`. The port comes from `PORT` or `PDF_TOOLS_PORT`, default 8000.

## Add a tool

Add one module to `app/tools/`. It is found automatically and appears in `/v1/capabilities`.

```python
from typing import Any

from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext, ToolLimits


class Options(NoOptions):
    level: int = 1


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import pdf as tools  # import parsers here, not at the top

    ctx.stage("processing")
    with tools.open_input(ctx) as pdf:
        pages = len(pdf.pages)
        tools.save(pdf, ctx.output_path)
    tools.check_output(ctx, pages)
    return {"pages": pages}  # becomes result.report


TOOL = Tool(
    id="example",
    capabilities=(99,),
    accepts=(PDF,),
    output=Output("example.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(max_pages=50, timeout_seconds=120),
)
```

- The API process imports the module for its declaration, so a parser imported at the top would load there. A test checks this.
- Type, size, archive limits, encryption and page count are checked before `run`.
- Raise `ToolError(code)` for expected failures. Other exceptions become `conversion-failed`, and only their type is logged.
- Write only inside `ctx.work_dir`. Validate the output before returning.
- `network_isolation` is `"required"` by default: without seccomp the tool is unavailable. Use `"preferred"` only for engines that cannot open connections, never for Office or HTML input.
- Set `address_space_bytes=None` for programs that reserve far more memory than they use, such as LibreOffice.
- Children cannot start a new session or process group, so that a kill reaches all of them.
- System packages belong in the `system` stage of the `Dockerfile`.

## Sandbox

| Control | Value |
|---|---|
| Process group | Killed on timeout, cancellation, lost lease, shutdown and after every run |
| Memory | Watchdog on resident memory every 0.1 s; `oom_score_adj` 1000 so that the kernel picks the tool first |
| Limits | CPU time per tool, 100 MiB per file, 256 open files, no core dumps, `nice` 19 |
| Network | seccomp allows only local sockets and blocks `io_uring`, `ptrace` and access to other processes |
| Files | Where the kernel offers Landlock: write access to the job's directory only, read access to programs and libraries. Exception: sockets in `/tmp`, see below |
| Environment | `PATH`, `HOME`, `TMPDIR` and `LANG` only |
| Input | Options and password arrive on standard input, never as arguments or variables |

If the platform refuses seccomp filters, tools that require isolation report `available: false` and answer `tool-unavailable`. The child checks this again by itself. Tools with `"preferred"` keep running without the filter, and the log contains `network-isolation-unavailable`.

A tool runs under the same user as the service, so file permissions do not separate jobs. Documents that wait and finished results therefore have no name: they are open files of the API process only, and its `/proc` entries are closed to other processes. The input is written into the job's directory just before the job runs, and the directory is deleted when it ends. `tests/test_isolation.py` checks this with a tool that searches for the documents of others.

## Office files

LibreOffice gets four layers, and each is tested without the others where that is possible:

1. `app/ooxml.py` writes a cleaned copy without references to the outside and refuses macros, ActiveX and embedded objects. LibreOffice finds objects by the element that refers to them, not by the type of the relationship, so the elements are checked.
2. `app/office.py` starts it with a new profile per job that disables macros and links. `DisableActiveContent` stays off, because it also drops every chart; what else it blocks (OLE objects and DDE) is stopped by the first layer.
3. The seccomp filter blocks the network. Without it the three tools are unavailable.
4. Landlock, where available, limits files to the job's directory. LibreOffice also insists on a socket in `/tmp`, so tools may create sockets there and delete files; the service removes the sockets after each job.

Fonts, LibreOffice, a reduced Java runtime and veraPDF are in the `system` stage of the `Dockerfile`. Tests that need them are skipped outside of the image.

## Size

The runtime image is 350 MB compressed and 1.26 GB unpacked, of which LibreOffice with its fonts takes 480 MB and Java with veraPDF 74 MB.

Measured in the image with 512 MB and 0.1 CPU:

| Tool | Input | Seconds | Peak memory of the container |
|---|---|---|---|
| `word-to-pdf` | 5 / 48 pages | 13 / 17 | 158 MB |
| `excel-to-pdf` | 1,600 / 50,000 cells | 10 / 21 | 232 MB |
| `powerpoint-to-pdf` | 10 / 40 slides | 20 / 48 | 155 MB |
| `pdf-to-word` | 2 / 30 pages | 8 / 47 | 118 MB |
| `pdf-to-excel` | 5 / 50 pages | 12 / 44 | 91 MB |
| `pdf-to-html` | 2 / 50 pages | 7 / 67 | 101 MB |
| `pdf-to-pdfa` | 2 pages / 30 pages as pictures | 25 / 29 | 165 MB |
| `deskew` | 3 / 30 scans | 15 / 40 | 109 MB |
| `compress` | 3 scans / 8 scans, 18 MB | 9 / 21 | 134 MB |
