"""ASGI middleware for headers, unexpected errors and unread request bodies."""

import asyncio
import contextlib
import logging

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app import logs
from app.errors import ApiError

_HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Referrer-Policy": "no-referrer",
}
_DRAIN_SECONDS = 15


class HttpControls:
    def __init__(self, app: ASGIApp, max_drain_bytes: int) -> None:
        self._app = app
        self._max_drain_bytes = max_drain_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        started = False
        body_read = scope["method"] != "POST"
        waits_for_continue = Headers(scope=scope).get("expect", "").lower() == "100-continue"

        async def tracked_receive() -> Message:
            nonlocal body_read, waits_for_continue
            message = await receive()
            waits_for_continue = False
            if message["type"] == "http.disconnect" or not message.get("more_body", False):
                body_read = True
            return message

        async def drain() -> None:
            left = self._max_drain_bytes
            with contextlib.suppress(TimeoutError):
                async with asyncio.timeout(_DRAIN_SECONDS):
                    while not body_read and left > 0:
                        left -= len((await tracked_receive()).get("body", b""))

        async def guarded_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                MutableHeaders(scope=message).update(_HEADERS)
            last = message["type"] == "http.response.body" and not message.get("more_body", False)
            if last and not body_read and not waits_for_continue:
                # Closing with unread data resets the connection, and the client
                # may lose an answer such as queue-full. Discard the rest instead.
                await send({**message, "more_body": True})
                await drain()
                message = {"type": "http.response.body", "body": b""}
            await send(message)

        try:
            await self._app(scope, tracked_receive, guarded_send)
        except Exception:
            logs.event("request-crashed", level=logging.ERROR, exc_info=True)
            if started:
                raise
            error = ApiError("internal-error")
            response = JSONResponse(error.body(), error.status)
            await response(scope, tracked_receive, guarded_send)
