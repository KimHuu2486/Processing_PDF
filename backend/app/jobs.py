"""Job state, the queue and the life of temporary files. Everything is in memory."""

import asyncio
import contextlib
import hashlib
import hmac
import logging
import secrets
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, BinaryIO, Literal

from app import logs, sandbox
from app.errors import ApiError, ErrorCode
from app.limits import OutboundBudget
from app.runner import Outcome, Runner, RunRequest, probe_network_isolation
from app.settings import Settings
from app.tool import Tool
from app.workspace import Workspace, open_result, place_input, remove

Status = Literal["uploading", "queued", "running", "succeeded", "failed", "cancelled"]
_ACTIVE: frozenset[Status] = frozenset({"uploading", "queued", "running"})
_RETRY_SECONDS = 30
_TICK_SECONDS = 1.0


@dataclass(eq=False)
class Job:
    id: str
    tool: Tool
    client: str = field(repr=False)
    """The address, for the limits only. It must never reach a log."""
    directory: Path
    document: BinaryIO
    """The input until the job starts, the result afterwards."""
    token_digest: bytes
    expires: float
    last_seen: float
    status: Status = "uploading"
    stage: str | None = None
    input_bytes: int = 0
    request: RunRequest | None = None
    outcome: Outcome | None = None
    error: ApiError | None = None
    reserved_bytes: int = 0
    cancel: asyncio.Event = field(default_factory=asyncio.Event)
    ended: asyncio.Event = field(default_factory=asyncio.Event)


@dataclass(frozen=True)
class Download:
    stream: BinaryIO
    size: int
    seconds_left: float


def _digest(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


class JobManager:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._workspace = Workspace(settings.work_dir)
        self._runner = Runner(settings.memory_limit_bytes, settings.inspect_timeout_seconds)
        self._budget = OutboundBudget(
            settings.daily_outbound_bytes,
            settings.client_daily_outbound_bytes or settings.daily_outbound_bytes,
        )
        self._jobs: dict[str, Job] = {}
        self._queue: deque[Job] = deque()
        self._running: Job | None = None
        self._downloading_bytes = 0
        self._wake = asyncio.Event()
        self._tasks: list[asyncio.Task[None]] = []
        self._tick = min(_TICK_SECONDS, settings.sweep_seconds)
        self._shutting_down = False
        self.network_isolated = False

    # Life of the service

    async def start(self) -> None:
        self._workspace.open()
        self.network_isolated = await probe_network_isolation()
        if not self.network_isolated:
            logs.event("network-isolation-unavailable", level=logging.WARNING)
        self._tasks = [asyncio.create_task(self._work()), asyncio.create_task(self._housekeeping())]

    def begin_shutdown(self) -> None:
        """Refuse new jobs and stop the current ones. Safe to call twice."""
        if self._shutting_down:
            return
        self._shutting_down = True
        logs.event("shutdown-started")
        for job in list(self._jobs.values()):
            self._cancel(job)

    async def close(self) -> None:
        self.begin_shutdown()
        with contextlib.suppress(TimeoutError):
            async with asyncio.timeout(10):
                for job in list(self._jobs.values()):
                    if job.status == "running":
                        await job.ended.wait()
        for task in self._tasks:
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        for job in list(self._jobs.values()):
            self._forget(job)
        self._workspace.sweep(())

    # Admission

    def is_available(self, tool: Tool) -> bool:
        return self.network_isolated or tool.network_isolation == "preferred"

    def check_admission(self, tool: Tool, client: str) -> None:
        """Raise when a job cannot be accepted. Needs nothing from the request body."""
        if self._shutting_down:
            raise ApiError("server-restarting", retry_after=_RETRY_SECONDS)
        if not self.is_available(tool):
            raise ApiError("tool-unavailable")
        if self._budget.is_used_up(client):
            raise self._daily_limit()
        if any(job.status == "uploading" and job.client == client for job in self._jobs.values()):
            raise ApiError("queue-full", retry_after=_RETRY_SECONDS)
        active = sum(job.status in _ACTIVE for job in self._jobs.values())
        stored = self._downloading_bytes + sum(job.reserved_bytes for job in self._jobs.values())
        if active > self._settings.max_waiting or stored >= self._settings.max_stored_bytes:
            raise ApiError("queue-full", retry_after=_RETRY_SECONDS)

    def _daily_limit(self) -> ApiError:
        seconds = self._budget.seconds_until_reset()
        # Also in the body, because the status of a failed job has no Retry-After.
        return ApiError("daily-limit", details={"retryAfter": seconds}, retry_after=seconds)

    def reserve(self, tool: Tool, client: str) -> tuple[Job, str]:
        """Take a place in the queue before the upload starts."""
        self.check_admission(tool, client)
        job_id, token = secrets.token_hex(16), secrets.token_urlsafe(16)
        now = time.monotonic()
        job = Job(
            id=job_id,
            tool=tool,
            client=client,
            directory=self._workspace.directory(job_id),
            document=self._workspace.private_file(),
            token_digest=_digest(token),
            # One tick early, so the promised time is never exceeded.
            expires=now + self._settings.retention_seconds - self._tick,
            last_seen=now,
        )
        self._jobs[job_id] = job
        return job, token

    def submit(self, job: Job, request: RunRequest, input_bytes: int) -> None:
        if job.cancel.is_set():
            raise ApiError("server-restarting", retry_after=_RETRY_SECONDS)
        job.request, job.input_bytes = request, input_bytes
        job.status, job.last_seen = "queued", time.monotonic()
        self._queue.append(job)
        self._wake.set()

    def abandon(self, job: Job) -> None:
        """Drop a job whose upload did not succeed."""
        job.status = "cancelled"
        self._forget(job)

    # Access by clients

    def find(self, job_id: str, token: str | None) -> Job:
        job = self._jobs.get(job_id)
        if job is None or job.status == "uploading":
            raise ApiError("job-not-found")
        if token is None or not hmac.compare_digest(_digest(token), job.token_digest):
            raise ApiError("invalid-token")
        return job

    def poll(self, job: Job) -> dict[str, Any]:
        job.last_seen = time.monotonic()
        body: dict[str, Any] = {"status": job.status, "stage": job.stage, "position": None}
        if job.status == "running":
            body["position"] = 0
        elif job.status == "queued":
            body["position"] = self._queue.index(job) + (self._running is not None)
        if job.error is not None:
            body["error"] = job.error.payload()
        if job.status == "succeeded" and job.outcome is not None:
            body["result"] = {
                "filename": job.tool.output.filename,
                "mediaType": job.tool.output.media_type,
                "bytes": job.outcome.output_bytes,
                "pages": job.outcome.pages,
                "report": job.outcome.report,
            }
        return body

    def take_result(self, job: Job) -> Download:
        """Hand over the result. The job is gone afterwards."""
        if job.error is not None:
            raise job.error
        if job.status != "succeeded":
            raise ApiError("not-ready", retry_after=2)
        size = job.reserved_bytes
        job.reserved_bytes = 0
        self._downloading_bytes += size
        self._jobs.pop(job.id, None)
        return Download(job.document, size, max(0.0, job.expires - time.monotonic()))

    def download_ended(self, size: int) -> None:
        self._downloading_bytes -= size

    async def delete(self, job: Job) -> None:
        """Cancel and delete. Returns when the files are gone."""
        was_running = job.status == "running"
        self._jobs.pop(job.id, None)
        self._cancel(job)
        if was_running:
            await job.ended.wait()
        self._forget(job)

    # Internals

    def _cancel(self, job: Job) -> None:
        job.cancel.set()
        if job.status == "queued":
            self._queue.remove(job)
            self._end(job, "cancelled")
            job.document.close()

    def _forget(self, job: Job) -> None:
        self._jobs.pop(job.id, None)
        self._refund(job)
        # The upload and the worker close the file themselves.
        if job.status not in ("uploading", "running"):
            job.document.close()

    def _refund(self, job: Job) -> None:
        if job.reserved_bytes:
            self._budget.refund(job.client, job.reserved_bytes)
            job.reserved_bytes = 0

    def _end(
        self, job: Job, error: ErrorCode | None, details: dict[str, Any] | None = None
    ) -> None:
        if error is None:
            job.status = "succeeded"
        else:
            job.status = "cancelled" if error == "cancelled" else "failed"
            is_limit = error == "daily-limit"
            job.error = self._daily_limit() if is_limit else ApiError(error, details=details)
        # The password and the options are not needed any more.
        job.request = None
        job.stage = None
        job.ended.set()

    async def _work(self) -> None:
        while True:
            await self._wake.wait()
            if not self._queue:
                self._wake.clear()
                continue
            job = self._queue.popleft()
            self._running = job
            started = time.monotonic()
            try:
                await self._execute(job)
            except Exception:
                logs.event("job-crashed", level=logging.ERROR, exc_info=True, job=job.id)
                self._end(job, "internal-error")
            finally:
                self._running = None
                if job.status != "succeeded" or job.id not in self._jobs:
                    if job.status == "running":
                        self._end(job, "cancelled")
                    self._refund(job)
                    job.document.close()
                self._log(job, time.monotonic() - started)

    async def _execute(self, job: Job) -> None:
        assert job.request is not None
        if self._budget.is_used_up(job.client):
            # An earlier job used the rest while this one waited.
            self._end(job, "daily-limit")
            return
        job.status, job.stage = "running", "starting"

        def on_stage(stage: str) -> None:
            job.stage = stage

        try:
            await asyncio.to_thread(place_input, job.document, job.directory)
            job.document.close()
            job.outcome = outcome = await self._runner.run(job.request, on_stage, job.cancel)
            result = open_result(job.directory) if outcome.error is None else None
        finally:
            await asyncio.to_thread(remove, job.directory)
            sandbox.remove_sockets()
        error = "cancelled" if job.cancel.is_set() else outcome.error
        if result is not None:
            job.document = result
        elif error is None:
            error = "conversion-failed"
        if error is None and not self._budget.reserve(job.client, outcome.output_bytes):
            error = "daily-limit"
        if error is None:
            job.reserved_bytes = outcome.output_bytes
        self._end(job, error, outcome.details)

    @staticmethod
    def _log(job: Job, seconds: float) -> None:
        outcome = job.outcome or Outcome()
        logs.event(
            "job-finished",
            job=job.id,
            tool=job.tool.id,
            status=job.status,
            sizeBucket=logs.size_bucket(job.input_bytes),
            pages=outcome.pages,
            durationMs=round(seconds * 1000),
            exitCode=outcome.exit_code,
            error=job.error.code if job.error else None,
            exception=outcome.exception,
        )

    async def _housekeeping(self) -> None:
        next_sweep = 0.0
        while True:
            await asyncio.sleep(self._tick)
            try:
                now = time.monotonic()
                for job in list(self._jobs.values()):
                    if now >= job.expires:
                        self._cancel(job)
                        self._forget(job)
                    elif (
                        job.status in ("queued", "running")
                        and now - job.last_seen > self._settings.lease_seconds
                    ):
                        self._cancel(job)
                if now >= next_sweep:
                    self._budget.purge()
                    next_sweep = now + self._settings.sweep_seconds
                    kept = {*self._jobs, *([self._running.id] if self._running else [])}
                    self._workspace.sweep(kept)
            except Exception:
                logs.event("housekeeping-failed", level=logging.ERROR, exc_info=True)
