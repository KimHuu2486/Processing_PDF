import json
import os
import signal
import socket
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import httpx
import pytest

BACKEND = Path(__file__).resolve().parent.parent
ORIGIN = "https://app.example"


class Job:
    def __init__(self, server: "Server", response: httpx.Response) -> None:
        body = response.json()
        self.server = server
        self.created: dict[str, Any] = body
        self.id: str = body["jobId"]
        self.token: str = body["token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        self.url = f"/v1/jobs/{self.id}"

    def status(self) -> dict[str, Any]:
        response = self.server.http.get(self.url, headers=self.headers)
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body

    def wait(self, *states: str, timeout: float = 60) -> dict[str, Any]:
        wanted = states or ("succeeded", "failed", "cancelled")
        deadline = time.monotonic() + timeout
        while (body := self.status())["status"] not in wanted:
            assert time.monotonic() < deadline, body
            time.sleep(0.05)
        return body

    def result(self) -> httpx.Response:
        return self.server.http.get(f"{self.url}/result", headers=self.headers)

    def delete(self) -> httpx.Response:
        return self.server.http.delete(self.url, headers=self.headers)


class Server:
    """The service in its own process, as it runs in production."""

    def __init__(self, directory: Path, env: dict[str, str], wrapper: list[str]) -> None:
        self.directory = directory
        self.work_dir = directory / "jobs"
        self.log_path = directory / "server.log"
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            self.port = probe.getsockname()[1]
        defaults = {
            "PDF_TOOLS_WORK_DIR": str(self.work_dir),
            "PDF_TOOLS_HOST": "127.0.0.1",
            "PDF_TOOLS_ALLOWED_ORIGINS": ORIGIN,
            "PDF_TOOLS_JOBS_PER_WINDOW": "10000",
            "PDF_TOOLS_POLLS_PER_MINUTE": "100000",
            "PORT": str(self.port),
        }
        self._environment = {
            "PATH": os.environ["PATH"],
            "PYTHONPATH": str(BACKEND),
            **defaults,
            **{f"PDF_TOOLS_{name}": value for name, value in env.items()},
        }
        self._wrapper = wrapper
        self.http = httpx.Client(base_url=f"http://127.0.0.1:{self.port}", timeout=60)
        self.start()

    def start(self) -> None:
        with self.log_path.open("ab") as log:
            self.process = subprocess.Popen(
                [sys.executable, *self._wrapper, "-m", "tests.serve"],
                cwd=BACKEND,
                env=self._environment,
                stderr=log,
                stdout=log,
            )
        deadline = time.monotonic() + 60
        while True:
            try:
                if self.http.get("/health").status_code == 200:
                    return
            except httpx.TransportError:
                pass
            assert self.process.poll() is None, self.log()
            assert time.monotonic() < deadline, self.log()
            time.sleep(0.05)

    def log(self) -> str:
        return self.log_path.read_text()

    def events(self, name: str) -> list[dict[str, Any]]:
        lines = [json.loads(line) for line in self.log().splitlines()]
        return [line for line in lines if line["event"] == name]

    def job_dirs(self) -> list[str]:
        return sorted(item.name for item in self.work_dir.iterdir())

    def post(
        self,
        tool: str,
        data: bytes,
        options: dict[str, Any] | None = None,
        *,
        name: str = "in.pdf",
        password: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        fields = {}
        if options is not None:
            fields["options"] = json.dumps(options)
        if password is not None:
            fields["password"] = password
        return self.http.post(
            f"/v1/jobs/{tool}", files={"file": (name, data)}, data=fields, headers=headers
        )

    def submit(self, tool: str, data: bytes, *args: Any, **kwargs: Any) -> Job:
        response = self.post(tool, data, *args, **kwargs)
        assert response.status_code == 202, response.text
        return Job(self, response)

    def stop(self, sig: int = signal.SIGTERM) -> None:
        if self.process.poll() is None:
            self.process.send_signal(sig)
        self.process.wait(30)


StartServer = Callable[..., Server]


@pytest.fixture(scope="session")
def server() -> Iterator[Server]:
    """A shared server. Each test must leave it without active jobs."""
    with tempfile.TemporaryDirectory() as directory:
        running = Server(Path(directory), {}, [])
        yield running
        running.stop()


@pytest.fixture
def start_server(tmp_path: Path) -> Iterator[StartServer]:
    """Starts servers with their own settings."""
    started: list[Server] = []

    def start(*, wrapper: list[str] | None = None, **env: str) -> Server:
        directory = tmp_path / f"server{len(started)}"
        directory.mkdir()
        started.append(Server(directory, env, wrapper or []))
        return started[-1]

    yield start
    for item in started:
        item.stop(signal.SIGKILL)
        item.http.close()


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Engines exist only in the image. There, a missing one must fail the tests."""
    if os.environ.get("PDF_TOOLS_IN_IMAGE"):
        return
    engines = {
        "needs_libreoffice": Path("/usr/bin/soffice"),
        "needs_verapdf": Path("/opt/verapdf/bin"),
    }
    for item in items:
        for marker, program in engines.items():
            if item.get_closest_marker(marker) and not program.exists():
                item.add_marker(pytest.mark.skip(reason=f"{program} is not installed"))
