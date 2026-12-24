import contextlib
import os
import signal
import socket
import stat
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest

from tests.conftest import Server, StartServer
from tests.processes import processes_in, wait_until
from tests.samples import make_pdf

SLEEP = {"action": "sleep-with-family"}
UPLOAD_HEAD = (
    "POST /v1/jobs/{tool} HTTP/1.1\r\nHost: x\r\nContent-Length: {length}\r\n"
    "X-Forwarded-For: {address}\r\n"
    "Content-Type: multipart/form-data; boundary=x\r\n\r\n"
    '--x\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n%PDF-1.7\n'
)


def start_upload(
    server: Server,
    tool: str = "probe-echo",
    length: int = 1_000_000,
    content: bytes = b"x" * 50_000,
    address: str = "192.0.2.1",
) -> socket.socket:
    connection = socket.create_connection(("127.0.0.1", server.port), timeout=20)
    head = UPLOAD_HEAD.format(tool=tool, length=length, address=address)
    connection.sendall(head.encode() + content)
    return connection


def read_answer(connection: socket.socket) -> bytes:
    """Read one JSON error. The connection may stay open afterwards."""
    answer = b""
    while b"}}" not in answer:
        chunk = connection.recv(65536)
        assert chunk, answer
        answer += chunk
    return answer


def is_clean(server: Server) -> bool:
    return server.job_dirs() == [] and processes_in(server.work_dir) == []


def test_work_directories_are_private(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"})
    wait_until(lambda: len(processes_in(server.work_dir)) >= 1)
    directory = server.work_dir / server.job_dirs()[0]
    assert stat.S_IMODE(server.work_dir.stat().st_mode) == 0o700
    assert stat.S_IMODE(directory.stat().st_mode) == 0o700
    assert stat.S_IMODE((directory / "input").stat().st_mode) == 0o600
    job.delete()


def test_cancelling_a_running_job_stops_its_processes(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    job.wait("running")
    wait_until(lambda: len(processes_in(server.work_dir)) >= 3)
    started = time.monotonic()
    assert job.delete().status_code == 204
    # The answer means that the data is already gone.
    assert is_clean(server)
    assert time.monotonic() - started < 3


def test_cancelling_a_waiting_job(server: Server) -> None:
    running = server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"})
    waiting = server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"})
    assert waiting.delete().status_code == 204
    assert server.http.get(waiting.url, headers=waiting.headers).status_code == 404
    assert running.wait("running")["position"] == 0
    running.delete()


def test_timeout(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    assert job.wait()["error"]["code"] == "job-timeout"
    assert job.result().status_code == 504
    assert is_clean(server)


def test_lease_expiry_cancels_a_job_that_nobody_polls(start_server: StartServer) -> None:
    server = start_server(LEASE_SECONDS="1")
    abandoned = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    waiting = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    # The directory is made just before the job runs, so an early look would find nothing.
    wait_until(lambda: not is_clean(server))
    wait_until(lambda: is_clean(server), timeout=5)
    for job in (abandoned, waiting):
        body = job.status()
        assert body["status"] == "cancelled"
        assert body["error"]["code"] == "cancelled"


def test_polling_keeps_the_lease(start_server: StartServer) -> None:
    server = start_server(LEASE_SECONDS="1")
    job = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    # The tool's own timeout of 3 s ends it, not the lease.
    assert job.wait()["error"]["code"] == "job-timeout"


def test_a_finished_result_does_not_need_polling(start_server: StartServer) -> None:
    server = start_server(LEASE_SECONDS="0.5")
    job = server.submit("probe-echo", make_pdf(1))
    job.wait("succeeded")
    time.sleep(1.5)
    assert job.result().status_code == 200


def test_everything_is_deleted_after_the_retention_time(start_server: StartServer) -> None:
    server = start_server(RETENTION_SECONDS="2.5", SWEEP_SECONDS="0.2")
    done = server.submit("probe-echo", make_pdf(1))
    done.wait("succeeded")
    running = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    wait_until(lambda: not is_clean(server))
    wait_until(lambda: is_clean(server), timeout=6)
    for job in (done, running):
        assert server.http.get(job.url, headers=job.headers).status_code == 404


def test_disconnect_during_upload(server: Server) -> None:
    connection = start_upload(server)
    connection.close()
    # The place in the queue is free again.
    jobs = [server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"}) for _ in range(3)]
    for job in jobs:
        job.delete()


def test_one_unfinished_upload_for_each_address(start_server: StartServer) -> None:
    server = start_server(TRUSTED_PROXY_HOPS="1", JOBS_PER_WINDOW="2")
    first, second = ({"X-Forwarded-For": f"203.0.113.{item}"} for item in (1, 2))
    upload = start_upload(server, address="203.0.113.1")
    time.sleep(0.5)  # until the server has read the head of the request
    refused = server.post("probe-echo", make_pdf(1), headers=first)
    assert refused.json()["error"]["code"] == "queue-full"
    assert int(refused.headers["retry-after"]) > 0
    server.submit("probe-echo", make_pdf(1), headers=second).delete()
    upload.close()
    # The refusals did not count as jobs, so one of the two is left.
    wait_until(lambda: server.post("probe-echo", make_pdf(1), headers=first).status_code == 202)


def test_stalled_upload_times_out(start_server: StartServer) -> None:
    server = start_server(UPLOAD_TIMEOUT_SECONDS="1")
    connection = start_upload(server)
    answer = read_answer(connection)
    assert b"408" in answer.split(b"\r\n")[0]
    assert b"upload-timeout" in answer
    wait_until(lambda: is_clean(server))


def test_refused_upload_still_receives_the_answer(server: Server) -> None:
    """The answer must survive although the body was not read."""
    jobs = [server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"}) for _ in range(3)]
    with socket.create_connection(("127.0.0.1", server.port), timeout=20) as connection:
        length = 15_000_000
        head = UPLOAD_HEAD.format(tool="probe-echo", length=length, address="192.0.2.1").encode()
        connection.sendall(head)
        # Sending everything first is what many clients do.
        connection.sendall(b"x" * (length - 1000))
        assert b"queue-full" in read_answer(connection)
    for job in jobs:
        job.delete()


def test_disconnect_during_download(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "big-output"})
    job.wait("succeeded")
    with server.http.stream("GET", job.url + "/result", headers=job.headers) as response:
        next(response.iter_raw())
    wait_until(lambda: is_clean(server))
    assert server.http.get(job.url, headers=job.headers).status_code == 404


def test_sigterm_stops_jobs_and_deletes_files(start_server: StartServer) -> None:
    server = start_server()
    running = server.submit("probe-misbehave", make_pdf(1), SLEEP)
    server.submit("probe-misbehave", make_pdf(1), SLEEP)
    running.wait("running")
    wait_until(lambda: len(processes_in(server.work_dir)) >= 3)
    upload = start_upload(server)
    started = time.monotonic()
    server.stop()
    assert time.monotonic() - started < 10
    assert server.process.returncode in (0, -signal.SIGTERM)
    assert server.job_dirs() == []
    assert processes_in(server.work_dir) == []
    upload.close()


def test_restart_after_a_crash_purges_old_files(start_server: StartServer) -> None:
    server = start_server()
    server.submit("probe-misbehave", make_pdf(1), {"action": "sleep"}).wait("running")
    wait_until(lambda: len(processes_in(server.work_dir)) >= 1)
    server.stop(signal.SIGKILL)
    assert len(server.job_dirs()) == 1
    # The tool does not outlive the service.
    wait_until(lambda: processes_in(server.work_dir) == [])
    unrelated = server.work_dir / "keep.txt"
    unrelated.write_text("not a job")
    server.start()
    assert server.job_dirs() == ["keep.txt"]


def test_refuses_a_work_directory_that_others_control(
    tmp_path: Path, start_server: StartServer
) -> None:
    target = tmp_path / "elsewhere"
    target.mkdir()
    link = tmp_path / "link"
    link.symlink_to(target)
    with pytest.raises(AssertionError, match="work directory"):
        start_server(WORK_DIR=str(link))


@pytest.mark.needs_seccomp
def test_without_seccomp_strict_tools_fail_closed(start_server: StartServer) -> None:
    server = start_server(wrapper=[str(Path(__file__).with_name("no_seccomp.py"))])
    tools = {item["id"]: item for item in server.http.get("/v1/capabilities").json()["tools"]}
    assert tools["probe-strict"]["available"] is False
    assert tools["probe-strict"]["unavailableReason"] == "network-isolation"
    assert tools["probe-echo"]["available"] is True
    refused = server.post("probe-strict", make_pdf(1))
    assert refused.status_code == 503
    assert refused.json()["error"]["code"] == "tool-unavailable"
    body = server.submit("probe-echo", make_pdf(1)).wait()
    assert body["result"]["report"]["noNewPrivs"] is True
    assert server.events("network-isolation-unavailable")


@pytest.mark.needs_seccomp
def test_child_checks_isolation_itself(tmp_path: Path) -> None:
    """Even if the API process were wrong about it, the child refuses."""
    script = (
        "import asyncio, sys; from pathlib import Path;"
        "from app.registry import Registry; from app.runner import *;"
        "tool = Registry.discover('tests.probe_tools').tools['probe-strict'];"
        "run = Runner(400 << 20, 10).run(RunRequest(tool, 'pdf', Path(sys.argv[1]), {}),"
        " print, asyncio.Event()); print(asyncio.run(run).error)"
    )
    (tmp_path / "input").write_bytes(make_pdf(1))
    wrapper = str(Path(__file__).with_name("no_seccomp.py"))
    result = subprocess.run(
        [sys.executable, wrapper, "-c", script, str(tmp_path)],
        capture_output=True,
        text=True,
        cwd=Path(__file__).parent.parent,
        env={**os.environ, "PYTHONPATH": "."},
    )
    assert result.stdout.split()[-1] == "tool-unavailable", result.stderr


def test_children_cannot_read_the_memory_of_the_service(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "read-parent"})
    assert job.wait()["result"]["report"] == {"mem": "Permission denied"}
    job.delete()


def test_out_of_memory_kill(start_server: StartServer) -> None:
    server = start_server(MEMORY_LIMIT_BYTES=str(100 * 1024 * 1024))
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "allocate"})
    assert job.wait()["error"]["code"] == "memory-limit"
    assert is_clean(server)
    after = server.submit("probe-echo", make_pdf(1))
    assert after.wait()["status"] == "succeeded"


def test_health_answers_while_a_tool_uses_the_cpu(server: Server) -> None:
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "spin"})
    job.wait("running")
    started = time.monotonic()
    assert server.http.get("/health").status_code == 200
    assert time.monotonic() - started < 1
    job.delete()


def test_slow_download_ends_with_the_retention_time(start_server: StartServer) -> None:
    server = start_server(RETENTION_SECONDS="3", SWEEP_SECONDS="0.2")
    job = server.submit("probe-misbehave", make_pdf(1), {"action": "big-output"})
    job_bytes = job.wait("succeeded")["result"]["bytes"]
    received = 0
    with server.http.stream("GET", job.url + "/result", headers=job.headers) as response:
        chunks = response.iter_raw()
        received += len(next(chunks))
        time.sleep(4)
        with contextlib.suppress(httpx.TransportError):
            for chunk in chunks:
                received += len(chunk)
    assert received < job_bytes
