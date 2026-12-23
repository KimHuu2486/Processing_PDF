"""Child process: runs one tool on one file.

Started by path in isolated mode. The request, including the password, arrives
on standard input. Replies are JSON lines on the original standard output.
"""

import importlib
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import sandbox


class Channel:
    """Replies to the API process. Nothing else can write to it."""

    def __init__(self) -> None:
        # The copy is not inherited by programs that a tool starts.
        self._stream = os.fdopen(os.dup(1), "w", encoding="utf-8")
        null = os.open(os.devnull, os.O_RDWR)
        os.dup2(null, 1)
        os.dup2(null, 2)

    def send(self, message: dict[str, Any]) -> None:
        self._stream.write(json.dumps(message) + "\n")
        self._stream.flush()


def _run(request: dict[str, Any], isolated: bool, channel: Channel) -> None:
    from app.errors import ToolError
    from app.filetypes import FILE_TYPES
    from app.tool import Tool, ToolContext

    tool: Tool = importlib.import_module(request["module"]).TOOL
    if tool.network_isolation == "required" and not isolated:
        raise ToolError("tool-unavailable")

    from app.inspection import inspect_input

    work_dir = Path(request["workDir"])
    ctx = ToolContext(
        input_path=work_dir / "input",
        output_path=work_dir / "output",
        work_dir=work_dir,
        file_type=FILE_TYPES[request["fileType"]],
        options=tool.options.model_validate(request["options"]),
        password=request["password"],
        limits=tool.limits,
        pages=None,
        _report_stage=lambda stage: channel.send({"stage": stage}),
    )
    ctx.stage("checking")
    ctx.pages = inspect_input(ctx, tool.tolerates_damage)
    channel.send({"checked": True, "pages": ctx.pages})
    report = tool.run(ctx)
    channel.send({"report": report, "pages": ctx.pages})


def main() -> int:
    channel = Channel()
    request = json.load(sys.stdin.buffer)
    os.dup2(os.open(os.devnull, os.O_RDONLY), 0)
    sandbox.die_with_parent(request["parentPid"])
    sandbox.limit_resources(request["cpuSeconds"], request["addressSpaceBytes"])
    if "workDir" in request:
        sandbox.restrict_files(Path(request["workDir"]))
    isolated = sandbox.block_network()
    if "module" not in request:
        channel.send({"report": {"networkBlocked": isolated}})
        return 0

    from app.errors import ToolError

    try:
        _run(request, isolated, channel)
    except ToolError as error:
        channel.send({"error": error.code, "details": error.details})
    except MemoryError:
        channel.send({"error": "memory-limit"})
    except Exception as error:
        # The message may contain paths or content, so only the type is passed on.
        channel.send({"error": "conversion-failed", "exception": type(error).__name__})
    else:
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
