"""Starts the service: ``python -m app``."""

import asyncio
import os
from types import FrameType

import uvicorn

from app import logs, sandbox
from app.api import create_app
from app.jobs import JobManager
from app.registry import Registry
from app.settings import Settings


class _Server(uvicorn.Server):
    """Stops jobs as soon as the signal arrives, not after open requests end."""

    def __init__(self, config: uvicorn.Config, manager: JobManager) -> None:
        super().__init__(config)
        self._manager = manager
        self._loop: asyncio.AbstractEventLoop | None = None

    async def serve(self, sockets: list[object] | None = None) -> None:  # type: ignore[override]
        self._loop = asyncio.get_running_loop()
        await super().serve(sockets)  # type: ignore[arg-type]

    def handle_exit(self, sig: int, frame: FrameType | None) -> None:
        if self._loop is not None:
            self._loop.call_soon_threadsafe(self._manager.begin_shutdown)
        super().handle_exit(sig, frame)


def serve(settings: Settings, registry: Registry) -> None:
    logs.configure()
    sandbox.hide_memory_from_children()
    app = create_app(settings, registry)
    config = uvicorn.Config(
        app,
        host=settings.host,
        port=settings.port,
        workers=1,
        access_log=False,
        log_config=None,
        log_level="warning",
        server_header=False,
        timeout_graceful_shutdown=5,
    )
    _Server(config, app.state.manager).run()


if __name__ == "__main__":
    serve(Settings.from_env(os.environ), Registry.discover("app.tools"))
