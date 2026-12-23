"""A tool must not reach documents of other people that wait on the server.

The probe runs as the same user as the service, like every tool.
"""

import secrets
import time
from pathlib import Path

import pytest

from tests.conftest import Job, Server, StartServer
from tests.processes import wait_until
from tests.samples import make_pdf
from tests.test_lifecycle import start_upload

WITHOUT_LANDLOCK = [str(Path(__file__).with_name("no_landlock.py"))]

pytestmark = pytest.mark.needs_seccomp


@pytest.fixture
def marker() -> str:
    """Unique, because the probe also sees the jobs of tests that run in parallel."""
    return secrets.token_hex(16)


def document_with(marker: str) -> bytes:
    return make_pdf(1) + b"\n%" + marker.encode()


def snoop(server: Server, data: bytes, marker: str, **options: object) -> Job:
    return server.submit("probe-snoop", data, {"marker": marker[::-1], **options})


@pytest.fixture(params=["plain", "landlock"])
def service(request: pytest.FixtureRequest, start_server: StartServer) -> Server:
    """Once without Landlock, because it must not be the only protection."""
    return start_server(wrapper=WITHOUT_LANDLOCK if request.param == "plain" else [])


def test_the_probe_can_find_a_document(start_server: StartServer, marker: str) -> None:
    """Otherwise finding nothing would prove nothing."""
    server = start_server(wrapper=WITHOUT_LANDLOCK)
    named = server.work_dir / "document"
    named.write_bytes(document_with(marker))
    report = snoop(server, document_with(marker), marker).wait()["result"]["report"]
    assert report["found"] == sorted(["own", str(named)])


def test_waiting_inputs_and_finished_results_are_out_of_reach(service: Server, marker: str) -> None:
    secret = document_with(marker)
    finished = service.submit("probe-echo", secret)
    finished.wait("succeeded")
    probe = snoop(service, make_pdf(1), marker, seconds=3, folders=["/dev/shm"])
    probe.wait("running")
    waiting = service.submit("probe-echo", secret)
    upload = start_upload(service, content=marker.encode() * 2000)
    report = probe.wait()["result"]["report"]
    upload.close()
    assert report["seen"] > 10
    assert report["found"] == []
    # They were really there all the time.
    waiting.wait("succeeded")
    assert marker.encode() in finished.result().content
    assert marker.encode() in waiting.result().content


def test_only_the_running_job_has_a_directory(server: Server) -> None:
    finished = server.submit("probe-echo", make_pdf(1))
    finished.wait("succeeded")
    assert server.job_dirs() == []
    running = server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"})
    waiting = server.submit("probe-echo", make_pdf(1))
    running.wait("running")
    wait_until(lambda: server.job_dirs() == [f"job-{running.id}"])
    for job in (finished, running, waiting):
        job.delete()


@pytest.mark.needs_landlock
def test_landlock_limits_a_tool_to_its_own_directory(server: Server, marker: str) -> None:
    job = snoop(server, make_pdf(1), marker)
    denied = "Permission denied"
    report = job.wait()["result"]["report"]
    assert report["write"] == {"own": "allowed", "root": denied, "shm": denied, "tmp": denied}
    # The one exception, which LibreOffice needs. The service removes the name.
    assert report["socket"] == "allowed"
    assert not list(Path("/tmp").glob("OSL_PIPE_*_SingleOfficeIPC_test"))
    job.delete()


def test_result_that_has_a_second_name_is_refused(server: Server) -> None:
    """The other name would outlive the job."""
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "hard-link"})
    assert job.wait()["error"]["code"] == "conversion-failed"
    time.sleep(0.1)
    assert server.job_dirs() == []
