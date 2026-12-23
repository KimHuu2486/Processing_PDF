"""Starts child processes and supervises them from the API process."""

import asyncio
import contextlib
import json
import os
import re
import signal
import stat
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, get_args

from app.errors import ERROR_CODES, ErrorCode
from app.tool import Stage, Tool

_CHILD = Path(__file__).with_name("child.py")
_WATCH_SECONDS = 0.1
_MAX_MESSAGE_BYTES = 64 * 1024
_STAGES = frozenset(get_args(Stage))
_EXCEPTION_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,60}")
_PAGE_BYTES = os.sysconf("SC_PAGE_SIZE")


@dataclass(frozen=True)
class RunRequest:
    tool: Tool
    file_type: str
    work_dir: Path
    options: dict[str, Any]
    password: str | None = field(default=None, repr=False)


@dataclass
class Outcome:
    error: ErrorCode | None = None
    details: dict[str, Any] | None = None
    report: dict[str, Any] = field(default_factory=dict)
    pages: int | None = None
    output_bytes: int = 0
    exit_code: int | None = None
    exception: str | None = None


@dataclass
class _Conversation:
    """What the child has said so far. The child is not trusted."""

    on_stage: Callable[[str], None]
    changed: asyncio.Event = field(default_factory=asyncio.Event)
    checking_since: float | None = None
    report: dict[str, Any] | None = None
    error: ErrorCode | None = None
    details: dict[str, Any] | None = None
    exception: str | None = None
    pages: int | None = None
    broken: bool = False

    async def listen(self, stream: asyncio.StreamReader) -> None:
        try:
            while line := await stream.readline():
                self._receive(json.loads(line))
                self.changed.set()
        except (ValueError, TypeError, RecursionError):
            self.broken = True
            self.changed.set()

    def _receive(self, message: Any) -> None:
        if not isinstance(message, dict):
            raise TypeError
        if "stage" in message:
            if message["stage"] not in _STAGES:
                raise ValueError
            if message["stage"] == "checking":
                self.checking_since = time.monotonic()
            self.on_stage(message["stage"])
            return
        self.checking_since = None
        if isinstance(message.get("pages"), int):
            self.pages = message["pages"]
        if isinstance(message.get("report"), dict):
            self.report = message["report"]
        if "error" in message:
            if message["error"] not in ERROR_CODES:
                raise ValueError
            self.error = message["error"]
            if isinstance(message.get("details"), dict):
                self.details = message["details"]
            name = message.get("exception")
            if isinstance(name, str) and _EXCEPTION_NAME.fullmatch(name):
                self.exception = name


class ProcessGroup:
    """The child and everything it started."""

    def __init__(self, leader: int) -> None:
        self._leader = leader

    def members(self) -> dict[int, int]:
        """Live members and their resident bytes."""
        found = {}
        for name in os.listdir("/proc"):
            if not name.isdigit():
                continue
            try:
                with open(f"/proc/{name}/stat", "rb") as stream:
                    # The command name may contain spaces and brackets.
                    fields = stream.read().rpartition(b")")[2].split()
            except OSError:
                continue
            state, group, session, resident = fields[0], fields[2], fields[3], fields[21]
            if self._leader in (int(group), int(session)) and state not in (b"Z", b"X"):
                found[int(name)] = int(resident) * _PAGE_BYTES
        return found

    def kill(self) -> None:
        with contextlib.suppress(ProcessLookupError, PermissionError):
            os.killpg(self._leader, signal.SIGKILL)
        for pid in self.members():
            with contextlib.suppress(ProcessLookupError, PermissionError):
                os.kill(pid, signal.SIGKILL)

    async def kill_and_wait(self, patience: float = 5) -> None:
        deadline = time.monotonic() + patience
        self.kill()
        while self.members() and time.monotonic() < deadline:
            await asyncio.sleep(0.01)
            self.kill()


async def _start(work_dir: Path, request: dict[str, Any]) -> asyncio.subprocess.Process:
    process = await asyncio.create_subprocess_exec(
        sys.executable,
        "-I",
        "-B",
        str(_CHILD),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
        cwd=work_dir,
        env={
            "PATH": "/usr/local/bin:/usr/bin:/bin",
            "HOME": str(work_dir),
            "TMPDIR": str(work_dir),
            "LANG": "C.UTF-8",
        },
        start_new_session=True,
        limit=_MAX_MESSAGE_BYTES,
    )
    assert process.stdin is not None
    with contextlib.suppress(BrokenPipeError, ConnectionResetError):
        process.stdin.write(json.dumps({**request, "parentPid": os.getpid()}).encode())
        await process.stdin.drain()
    process.stdin.close()
    return process


class Runner:
    def __init__(self, memory_limit_bytes: int, inspect_timeout_seconds: float) -> None:
        self._memory_limit = memory_limit_bytes
        self._inspect_timeout = inspect_timeout_seconds

    async def run(
        self, request: RunRequest, on_stage: Callable[[str], None], cancel: asyncio.Event
    ) -> Outcome:
        limits = request.tool.limits
        conversation = _Conversation(on_stage)
        deadline = time.monotonic() + limits.timeout_seconds
        starting = asyncio.ensure_future(
            _start(
                request.work_dir,
                {
                    "module": request.tool.module,
                    "workDir": str(request.work_dir),
                    "fileType": request.file_type,
                    "options": request.options,
                    "password": request.password,
                    "cpuSeconds": limits.cpu_seconds,
                    "addressSpaceBytes": limits.address_space_bytes,
                },
            )
        )
        # Shielded, so a cancelled caller still learns the process ID and kills it.
        try:
            process = await asyncio.shield(starting)
        except asyncio.CancelledError:
            process = await starting
            await ProcessGroup(process.pid).kill_and_wait()
            raise
        group = ProcessGroup(process.pid)
        assert process.stdout is not None
        listener = asyncio.create_task(conversation.listen(process.stdout))
        try:
            stopped = await self._watch(process, group, conversation, cancel, deadline)
            await group.kill_and_wait()
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(asyncio.shield(listener), 1)
        finally:
            group.kill()
            listener.cancel()
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(process.wait(), 5)
        return self._conclude(process.returncode, stopped, conversation, request)

    async def _watch(
        self,
        process: asyncio.subprocess.Process,
        group: ProcessGroup,
        conversation: _Conversation,
        cancel: asyncio.Event,
        deadline: float,
    ) -> ErrorCode | None:
        """Wait for the end of the child. Return a code when it must be stopped."""
        cancelled = asyncio.create_task(cancel.wait())
        exited = asyncio.create_task(process.wait())
        try:
            while process.returncode is None:
                if cancelled.done():
                    return "cancelled"
                if conversation.broken:
                    return "conversion-failed"
                now = time.monotonic()
                limit = deadline
                if conversation.checking_since is not None:
                    limit = min(limit, conversation.checking_since + self._inspect_timeout)
                if now >= limit:
                    return "job-timeout"
                if sum(group.members().values()) > self._memory_limit:
                    return "memory-limit"
                conversation.changed.clear()
                message = asyncio.create_task(conversation.changed.wait())
                await asyncio.wait(
                    {cancelled, exited, message},
                    timeout=min(_WATCH_SECONDS, limit - now),
                    return_when=asyncio.FIRST_COMPLETED,
                )
                message.cancel()
            return None
        finally:
            cancelled.cancel()
            exited.cancel()

    @staticmethod
    def _conclude(
        exit_code: int | None,
        stopped: ErrorCode | None,
        conversation: _Conversation,
        request: RunRequest,
    ) -> Outcome:
        outcome = Outcome(pages=conversation.pages, exit_code=exit_code)
        if stopped is not None:
            outcome.error = stopped
        elif conversation.broken:
            outcome.error = "conversion-failed"
        elif conversation.error is not None:
            outcome.error = conversation.error
            outcome.details = conversation.details
            outcome.exception = conversation.exception
        elif exit_code == -signal.SIGKILL:
            # Nobody here killed it, so the kernel did when memory ran out.
            outcome.error = "memory-limit"
        elif exit_code == -signal.SIGXCPU:
            outcome.error = "job-timeout"
        elif exit_code != 0 or conversation.report is None:
            outcome.error = "conversion-failed"
        else:
            size = _regular_file_size(request.work_dir / "output")
            if size:
                outcome.report = conversation.report
                outcome.output_bytes = size
            else:
                outcome.error = "conversion-failed"
        return outcome


def _regular_file_size(path: Path) -> int:
    try:
        info = path.lstat()
    except OSError:
        return 0
    return info.st_size if stat.S_ISREG(info.st_mode) else 0


async def probe_network_isolation() -> bool:
    """Start a child the usual way and ask whether its network is blocked."""
    process = await _start(Path("/"), {"cpuSeconds": 10, "addressSpaceBytes": None})
    assert process.stdout is not None
    try:
        async with asyncio.timeout(30):
            reply = json.loads(await process.stdout.readline())
            await process.wait()
            return reply["report"]["networkBlocked"] is True
    except (TimeoutError, ValueError, KeyError, TypeError):
        return False
    finally:
        ProcessGroup(process.pid).kill()
