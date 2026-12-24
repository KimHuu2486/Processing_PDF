"""Runs a real tool in its real child process."""

import asyncio
import tempfile
from pathlib import Path
from typing import Any

from app.registry import Registry
from app.runner import Outcome, Runner, RunRequest

TOOLS = Registry.discover("app.tools")


def run_tool(
    tool: str, data: bytes, options: dict[str, Any] | None = None, password: str | None = None
) -> tuple[Outcome, bytes]:
    declared = TOOLS.tools[tool]
    with tempfile.TemporaryDirectory() as name:
        directory = Path(name)
        (directory / "input").write_bytes(data)
        request = RunRequest(declared, declared.accepts[0].id, directory, options or {}, password)
        runner = Runner(400 * 1024 * 1024, 10)
        outcome = asyncio.run(runner.run(request, lambda _: None, asyncio.Event()))
        output = directory / "output"
        return outcome, output.read_bytes() if outcome.error is None else b""


def succeed(
    tool: str, data: bytes, options: dict[str, Any] | None = None, password: str | None = None
) -> tuple[dict[str, Any], bytes]:
    outcome, output = run_tool(tool, data, options, password)
    assert outcome.error is None, outcome
    return outcome.report, output
