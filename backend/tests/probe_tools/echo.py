"""Copies the input and reports what the child can see about itself."""

import os
import resource
import shutil
from pathlib import Path
from typing import Any

from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext


class Options(NoOptions):
    note: str = ""


def run(ctx: ToolContext) -> dict[str, Any]:
    ctx.stage("processing")
    shutil.copyfile(ctx.input_path, ctx.output_path)
    status = Path("/proc/self/status").read_text()
    print("stdout from a tool must not reach the protocol")
    return {
        "note": ctx.options.note,
        "gotPassword": ctx.password is not None,
        "argv": Path("/proc/self/cmdline").read_bytes().replace(b"\0", b" ").decode(),
        "environ": dict(os.environ),
        "nice": os.nice(0),
        "oomScoreAdj": int(Path("/proc/self/oom_score_adj").read_text()),
        "core": resource.getrlimit(resource.RLIMIT_CORE)[0],
        "files": resource.getrlimit(resource.RLIMIT_NOFILE)[0],
        "fileSize": resource.getrlimit(resource.RLIMIT_FSIZE)[0],
        "cpu": resource.getrlimit(resource.RLIMIT_CPU)[0],
        "noNewPrivs": "NoNewPrivs:\t1" in status,
        "seccomp": "Seccomp:\t2" in status,
        "cwd": os.getcwd(),
        "isSessionLeader": os.getsid(0) == os.getpid(),
        "pages": ctx.pages,
    }


TOOL = Tool(
    id="probe-echo",
    capabilities=(),
    accepts=(PDF,),
    output=Output("echo.pdf", "application/pdf"),
    run=run,
    options=Options,
    accepts_password=True,
    network_isolation="preferred",
)
