"""Does whatever the test asks for, to exercise the supervision of children."""

import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from app.errors import ToolError
from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext, ToolLimits


class Options(NoOptions):
    action: str
    path: str = ""


def _errno(call: Any) -> str:
    try:
        call()
    except OSError as error:
        return os.strerror(error.errno or 0)
    return "allowed"


def _network() -> dict[str, str]:
    families = {
        "inet": socket.AF_INET,
        "inet6": socket.AF_INET6,
        "netlink": socket.AF_NETLINK,
        "unix": socket.AF_UNIX,
    }
    return {name: _errno(lambda f=family: socket.socket(f)) for name, family in families.items()}


def run(ctx: ToolContext) -> dict[str, Any]:
    options: Options = ctx.options
    ctx.stage("processing")
    ctx.output_path.write_bytes(b"%PDF-1.7 output")
    match options.action:
        case "sleep":
            time.sleep(60)
        case "sleep-with-family":
            nested = "import subprocess,time;subprocess.Popen(['sleep','61']);time.sleep(61)"
            subprocess.Popen([sys.executable, "-c", nested])
            time.sleep(60)
        case "orphan":
            subprocess.Popen(["sleep", "62"])
        case "spin":
            while True:
                pass
        case "allocate":
            blocks = []
            while True:
                blocks.append(os.urandom(4096) * 256)
                time.sleep(0.001)
        case "allocate-fast":
            data = bytearray()
            while True:
                data.extend(b"\1" * (32 * 1024 * 1024))
        case "crash":
            os.kill(os.getpid(), signal.SIGSEGV)
        case "raise":
            raise RuntimeError(f"secret detail about {ctx.input_path}")
        case "error":
            raise ToolError("no-tables-found", {"pages": 3})
        case "no-output":
            ctx.output_path.unlink()
        case "symlink":
            ctx.output_path.unlink()
            ctx.output_path.symlink_to("/etc/hostname")
        case "hard-link":
            os.link(ctx.output_path, ctx.work_dir / "second")
        case "network":
            return _network()
        case "escape":
            return {"setsid": _errno(os.setsid), "setpgid": _errno(lambda: os.setpgid(0, 0))}
        case "big-file":
            with ctx.output_path.open("wb") as stream:
                for _ in range(200):
                    stream.write(b"\0" * 1024 * 1024)
        case "big-output":
            ctx.output_path.write_bytes(os.urandom(30 * 1024 * 1024))
        case "flood":
            return {"x": "y" * 1_000_000}
        case "read-parent":
            return {"mem": _errno(lambda: Path(f"/proc/{os.getppid()}/mem").open("rb"))}
    return {}


TOOL = Tool(
    id="probe-misbehave",
    capabilities=(),
    accepts=(PDF,),
    output=Output("out.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(timeout_seconds=3, cpu_seconds=30, address_space_bytes=None),
    tolerates_damage=True,
    network_isolation="preferred",
)
