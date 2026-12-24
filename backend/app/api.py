"""HTTP routes."""

import asyncio
import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError
from starlette.exceptions import HTTPException
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import ClientDisconnect
from starlette.types import Receive, Scope, Send

from app import __version__
from app.errors import ApiError
from app.filetypes import check_magic
from app.http_controls import HttpControls
from app.jobs import Download, Job, JobManager
from app.limits import ClientAddress, RateLimiter
from app.registry import Registry
from app.runner import RunRequest
from app.settings import MIB, Settings
from app.tool import Tool
from app.uploads import Upload, receive_upload

_POLL_SECONDS = 2
_CHUNK = 64 * 1024


class ResultResponse(Response):
    """Streams a file that no longer has a name, then releases it."""

    def __init__(self, tool: Tool, download: Download, manager: JobManager) -> None:
        super().__init__(
            media_type=tool.output.media_type,
            headers={
                "Content-Disposition": f'attachment; filename="{tool.output.filename}"',
                "Content-Length": str(download.size),
            },
        )
        self._download = download
        self._manager = manager

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        try:
            with self._download.stream as stream:
                async with asyncio.timeout(self._download.seconds_left):
                    await send(
                        {
                            "type": "http.response.start",
                            "status": self.status_code,
                            "headers": self.raw_headers,
                        }
                    )
                    left = self._download.size
                    while left > 0 and (chunk := stream.read(min(_CHUNK, left))):
                        left -= len(chunk)
                        await send(
                            {"type": "http.response.body", "body": chunk, "more_body": left > 0}
                        )
        except TimeoutError:
            # Too slow. Returning early makes the server close the connection.
            return
        finally:
            self._manager.download_ended(self._download.size)


def _bearer(request: Request) -> str | None:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token if scheme.lower() == "bearer" and token else None


def _parse_options(tool: Tool, raw: str | None) -> dict[str, Any]:
    try:
        parsed = json.loads(raw) if raw else {}
        if not isinstance(parsed, dict):
            raise ApiError("invalid-options")
        return tool.options.model_validate(parsed).model_dump(mode="json")
    except ValidationError as error:
        # Names and reasons only: the values belong to the user.
        problems = [
            {"field": ".".join(map(str, item["loc"])), "problem": item["type"]}
            for item in error.errors(include_input=False, include_url=False)
        ]
        raise ApiError("invalid-options", details={"fields": problems[:10]}) from None
    except (ValueError, RecursionError):
        raise ApiError("invalid-options") from None


def create_app(settings: Settings, registry: Registry) -> FastAPI:
    manager = JobManager(settings)
    job_limiter = RateLimiter(settings.jobs_per_window, settings.job_window_seconds)
    poll_limiter = RateLimiter(settings.polls_per_minute, 60)
    address = ClientAddress(settings.trusted_proxy_hops)

    async def forget_idle_clients() -> None:
        while True:
            await asyncio.sleep(settings.sweep_seconds)
            job_limiter.purge()
            poll_limiter.purge()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        await manager.start()
        purge = asyncio.create_task(forget_idle_clients())
        try:
            yield
        finally:
            purge.cancel()
            await manager.close()

    production = settings.environment == "production"
    app = FastAPI(
        title="PDF Tools backend",
        version=__version__,
        lifespan=lifespan,
        docs_url=None if production else "/docs",
        redoc_url=None,
        openapi_url=None if production else "/openapi.json",
    )
    app.state.manager = manager
    app.add_middleware(HttpControls, max_drain_bytes=settings.max_upload_bytes + MIB)
    # Added last, so that it is outermost and also covers unexpected errors.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST", "DELETE"],
        allow_headers=["Authorization"],
        expose_headers=["Content-Disposition", "Retry-After"],
        allow_credentials=False,
        max_age=600,
    )

    @app.exception_handler(ApiError)
    async def api_error(_: Request, error: ApiError) -> JSONResponse:
        return JSONResponse(error.body(), error.status, error.headers())

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, error: HTTPException) -> JSONResponse:
        known = ApiError("method-not-allowed" if error.status_code == 405 else "not-found")
        return JSONResponse(known.body(), known.status, error.headers)

    def client_of(request: Request) -> str:
        return address.resolve(
            request.client.host if request.client else None,
            request.headers.get("x-forwarded-for"),
        )

    def take(limiter: RateLimiter, request: Request) -> None:
        if wait := limiter.take(client_of(request)):
            raise ApiError("rate-limited", retry_after=wait)

    def max_bytes(tool: Tool) -> int:
        return min(tool.limits.max_bytes, settings.max_upload_bytes)

    def describe(tool: Tool) -> dict[str, Any]:
        available = manager.is_available(tool)
        return {
            "id": tool.id,
            "capabilities": tool.capabilities,
            "available": available,
            **({} if available else {"unavailableReason": "network-isolation"}),
            "accepts": [
                {"extension": item.extension, "mediaType": item.media_type} for item in tool.accepts
            ],
            "acceptsPassword": tool.accepts_password,
            "maxBytes": max_bytes(tool),
            "maxPages": tool.limits.max_pages,
            "timeoutSeconds": tool.limits.timeout_seconds,
            "options": tool.options.model_json_schema(),
            "output": {
                "filename": tool.output.filename,
                "mediaType": tool.output.media_type,
            },
        }

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "version": __version__}

    @app.get("/v1/capabilities")
    async def capabilities() -> dict[str, Any]:
        return {
            "version": __version__,
            "retentionSeconds": settings.retention_seconds,
            "leaseSeconds": settings.lease_seconds,
            "pollSeconds": _POLL_SECONDS,
            "maxWaiting": settings.max_waiting,
            "tools": [describe(tool) for tool in registry.tools.values()],
        }

    @app.post("/v1/jobs/{tool_id}")
    async def create_job(tool_id: str, request: Request) -> Response:
        tool = registry.tools.get(tool_id)
        if tool is None:
            raise ApiError("tool-not-found")
        client = client_of(request)
        manager.check_admission(tool, client)
        take(job_limiter, request)
        job, token = manager.reserve(tool, client)
        try:
            upload = await _receive(request, job)
            file_type = check_magic(upload.head, upload.filename, upload.media_type, tool.accepts)
            options = _parse_options(tool, upload.options)
            run = RunRequest(tool, file_type.id, job.directory, options, upload.password)
            manager.submit(job, run, upload.size)
        except ClientDisconnect:
            manager.abandon(job)
            return Response(status_code=400)
        except BaseException:
            manager.abandon(job)
            raise
        status = manager.poll(job)
        body = {
            "jobId": job.id,
            "token": token,
            "status": status["status"],
            "position": status["position"],
        }
        return JSONResponse(body, 202)

    async def _receive(request: Request, job: Job) -> Upload:
        """Receive the body until it ends, takes too long or the service stops."""
        receiving = asyncio.create_task(
            receive_upload(
                request.headers.get("content-type"),
                request.stream(),
                job.document,
                max_bytes(job.tool),
            )
        )
        cancelled = asyncio.create_task(job.cancel.wait())
        try:
            await asyncio.wait(
                {receiving, cancelled},
                timeout=settings.upload_timeout_seconds,
                return_when=asyncio.FIRST_COMPLETED,
            )
            if receiving.done():
                return receiving.result()
            if cancelled.done():
                raise ApiError("server-restarting", retry_after=30)
            raise ApiError("upload-timeout")
        finally:
            cancelled.cancel()
            receiving.cancel()
            await asyncio.gather(receiving, return_exceptions=True)

    @app.get("/v1/jobs/{job_id}")
    async def job_status(job_id: str, request: Request) -> dict[str, Any]:
        take(poll_limiter, request)
        return manager.poll(manager.find(job_id, _bearer(request)))

    @app.get("/v1/jobs/{job_id}/result")
    async def job_result(job_id: str, request: Request) -> Response:
        take(poll_limiter, request)
        job = manager.find(job_id, _bearer(request))
        return ResultResponse(job.tool, manager.take_result(job), manager)

    @app.delete("/v1/jobs/{job_id}")
    async def delete_job(job_id: str, request: Request) -> Response:
        # Not rate limited: deleting data must always work.
        try:
            job = manager.find(job_id, _bearer(request))
        except ApiError as error:
            if error.code != "job-not-found":
                raise
        else:
            await manager.delete(job)
        return Response(status_code=204)

    return app
