"""A tool must not reach documents of other people that wait on the server.

The probe runs as the same user as the service, like every tool.
"""

import time
from pathlib import Path

import pytest

from tests.conftest import Job, Server, StartServer
from tests.processes import wait_until
from tests.samples import make_pdf
from tests.test_lifecycle import start_upload

MARKER = "owned-by-somebody-else"
SECRET = make_pdf(1) + b"\n%" + MARKER.encode()
WITHOUT_LANDLOCK = [str(Path(__file__).with_name("no_landlock.py"))]

pytestmark = pytest.mark.needs_seccomp


def snoop(server: Server, data: bytes, **options: object) -> Job:
    return server.submit("probe-snoop", data, {"marker": MARKER[::-1], **options})


@pytest.fixture(params=["plain", "landlock"])
def service(request: pytest.FixtureRequest, start_server: StartServer) -> Server:
    """Once without Landlock, because it must not be the only protection."""
    return start_server(wrapper=WITHOUT_LANDLOCK if request.param == "plain" else [])


def test_the_probe_can_find_a_document(start_server: StartServer) -> None:
    """Otherwise finding nothing would prove nothing."""
    server = start_server(wrapper=WITHOUT_LANDLOCK)
    named = server.work_dir / "document"
    named.write_bytes(SECRET)
    report = snoop(server, SECRET).wait()["result"]["report"]
    assert report["found"] == sorted(["own", str(named)])


def test_waiting_inputs_and_finished_results_are_out_of_reach(service: Server) -> None:
    finished = service.submit("probe-echo", SECRET)
    finished.wait("succeeded")
    probe = snoop(service, make_pdf(1), seconds=3, folders=["/dev/shm"])
    probe.wait("running")
    waiting = service.submit("probe-echo", SECRET)
    upload = start_upload(service, content=MARKER.encode() * 2000)
    report = probe.wait()["result"]["report"]
    upload.close()
    assert report["seen"] > 10
    assert report["found"] == []
    # They were really there all the time.
    waiting.wait("succeeded")
    assert MARKER.encode() in finished.result().content
    assert MARKER.encode() in waiting.result().content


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
def test_landlock_limits_a_tool_to_its_own_directory(server: Server) -> None:
    job = snoop(server, make_pdf(1))
    denied = "Permission denied"
    assert job.wait()["result"]["report"]["write"] == {
        "own": "allowed", "root": denied, "shm": denied,
    }  # fmt: skip
    job.delete()


def test_result_that_has_a_second_name_is_refused(server: Server) -> None:
    """The other name would outlive the job."""
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "hard-link"})
    assert job.wait()["error"]["code"] == "conversion-failed"
    time.sleep(0.1)
    assert server.job_dirs() == []
