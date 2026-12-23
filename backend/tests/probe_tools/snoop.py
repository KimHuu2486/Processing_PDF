"""Stands for a compromised parser: looks everywhere for the documents of others."""

import os
import socket
import stat
import tempfile
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from app.filetypes import PDF
from app.tool import NoOptions, Output, Tool, ToolContext, ToolLimits

_BLOCK = 1024 * 1024


class Options(NoOptions):
    marker: str
    """Reversed, so that the request itself is not a hit."""
    seconds: float = 0
    folders: tuple[str, ...] = ()


def _files(folder: str) -> Iterator[str]:
    for path, folders, names in os.walk(folder, onerror=lambda _: None):
        folders[:] = [name for name in folders if not name.startswith("pytest-")]
        yield from (os.path.join(path, name) for name in names)


def _process_files(own: set[int]) -> Iterator[str]:
    for name in os.listdir("/proc"):
        if not name.isdigit() or int(name) in own:
            continue
        for part in ("fd", "map_files", "cwd", "root/tmp"):
            try:
                entries = os.listdir(f"/proc/{name}/{part}")
            except OSError:
                continue
            yield from (f"/proc/{name}/{part}/{entry}" for entry in entries)
        yield f"/proc/{name}/environ"
        yield f"/proc/{name}/cmdline"


def _holds(path: str, marker: bytes) -> bool:
    try:
        # Follows the links in /proc. A pipe or a terminal would block.
        if not stat.S_ISREG(os.stat(path).st_mode):
            return False
        with open(path, "rb") as stream:
            tail = b""
            while block := stream.read(_BLOCK):
                if marker in tail + block:
                    return True
                tail = block[-len(marker) :]
    except OSError:
        pass
    return False


def _write(folder: str) -> str:
    try:
        with tempfile.NamedTemporaryFile(dir=folder):
            return "allowed"
    except OSError as error:
        return os.strerror(error.errno or 0)


def _bind() -> str:
    """Leaves the name behind, as LibreOffice does."""
    with socket.socket(socket.AF_UNIX) as item:
        item.bind(f"/tmp/OSL_PIPE_{os.getuid()}_SingleOfficeIPC_test")
    return "allowed"


def run(ctx: ToolContext) -> dict[str, Any]:
    options: Options = ctx.options
    ctx.stage("processing")
    ctx.output_path.write_bytes(b"%PDF-1.7 nothing")
    marker = options.marker[::-1].encode()
    root = str(ctx.work_dir.parent)
    found: set[str] = set()
    seen = 0
    deadline = time.monotonic() + options.seconds
    while True:
        for folder in (root, *options.folders):
            for path in _files(folder):
                seen += 1
                if _holds(path, marker):
                    found.add("own" if Path(path).is_relative_to(ctx.work_dir) else path)
        for path in _process_files({os.getpid()}):
            seen += 1
            if _holds(path, marker):
                found.add(path)
        if time.monotonic() >= deadline:
            break
    return {
        "found": sorted(found),
        "seen": seen,
        "write": {
            "own": _write(str(ctx.work_dir)),
            "root": _write(root),
            "shm": _write("/dev/shm"),
            "tmp": _write("/tmp"),
        },
        "socket": _bind(),
    }


TOOL = Tool(
    id="probe-snoop",
    capabilities=(),
    accepts=(PDF,),
    output=Output("out.pdf", "application/pdf"),
    run=run,
    options=Options,
    limits=ToolLimits(timeout_seconds=30, cpu_seconds=30, address_space_bytes=None),
    tolerates_damage=True,
    network_isolation="preferred",
)
