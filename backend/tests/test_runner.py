import asyncio
import time
from pathlib import Path
from typing import Any

import pytest

from app.registry import Registry
from app.runner import Outcome, Runner, RunRequest, probe_network_isolation
from tests.processes import processes_in
from tests.samples import encrypted_pdf, make_docx, make_pdf

REGISTRY = Registry.discover("tests.probe_tools")


class Run:
    def __init__(self, tmp_path: Path) -> None:
        self.dir = tmp_path / "job"
        self.dir.mkdir()
        self.stages: list[str] = []

    async def execute(
        self,
        tool: str,
        data: bytes,
        options: dict[str, Any] | None = None,
        password: str | None = None,
        *,
        cancel_after: float | None = None,
        file_type: str = "pdf",
        memory: int = 400 * 1024 * 1024,
        inspect_timeout: float = 10,
    ) -> Outcome:
        (self.dir / "input").write_bytes(data)
        cancel = asyncio.Event()
        if cancel_after is not None:
            asyncio.get_running_loop().call_later(cancel_after, cancel.set)
        runner = Runner(memory_limit_bytes=memory, inspect_timeout_seconds=inspect_timeout)
        return await runner.run(
            RunRequest(REGISTRY.tools[tool], file_type, self.dir, options or {}, password),
            self.stages.append,
            cancel,
        )

    def __call__(self, *args: Any, **kwargs: Any) -> Outcome:
        return asyncio.run(self.execute(*args, **kwargs))


@pytest.fixture
def run(tmp_path: Path) -> Run:
    return Run(tmp_path)


def misbehave(run: Run, action: str, **kwargs: Any) -> Outcome:
    return run("probe-misbehave", make_pdf(1), {"action": action}, **kwargs)


def test_success_reports_stages_pages_and_the_tools_report(run: Run) -> None:
    outcome = run("probe-echo", make_pdf(3), {"note": "hi"})
    assert outcome.error is None
    assert outcome.report["note"] == "hi"
    assert outcome.pages == 3
    assert run.stages == ["checking", "processing"]
    assert (run.dir / "output").read_bytes().startswith(b"%PDF-")


def test_child_runs_with_reduced_rights(run: Run) -> None:
    report = run("probe-echo", make_pdf(1)).report
    assert report["nice"] == 19
    assert report["oomScoreAdj"] == 1000
    assert report["core"] == 0
    assert report["files"] == 256
    assert report["fileSize"] == 100 * 1024 * 1024
    assert report["cpu"] == 60
    assert report["noNewPrivs"]
    assert report["isSessionLeader"]
    assert report["cwd"] == str(run.dir)
    assert set(report["environ"]) <= {"PATH", "HOME", "TMPDIR", "LANG", "LC_CTYPE"}
    assert report["environ"]["HOME"] == str(run.dir)


def test_password_is_not_in_arguments_or_environment(run: Run) -> None:
    outcome = run("probe-echo", make_pdf(1), password="hunter2-secret")
    assert outcome.report["gotPassword"]
    assert "hunter2" not in str(outcome.report)


@pytest.mark.needs_seccomp
def test_network_is_blocked_and_local_sockets_work(run: Run) -> None:
    denied = "Permission denied"
    assert misbehave(run, "network").report == {
        "inet": denied, "inet6": denied, "netlink": denied, "unix": "allowed",
    }  # fmt: skip


@pytest.mark.needs_seccomp
def test_child_cannot_leave_its_process_group(run: Run) -> None:
    denied = "Operation not permitted"
    assert misbehave(run, "escape").report == {"setsid": denied, "setpgid": denied}


def test_timeout_kills_the_whole_process_group(run: Run) -> None:
    started = time.monotonic()
    outcome = misbehave(run, "sleep-with-family")
    assert outcome.error == "job-timeout"
    assert 3 <= time.monotonic() - started < 6
    assert processes_in(run.dir) == []


def test_cancel_kills_the_whole_process_group(run: Run) -> None:
    started = time.monotonic()
    outcome = misbehave(run, "sleep-with-family", cancel_after=1)
    assert outcome.error == "cancelled"
    assert time.monotonic() - started < 2.5
    assert processes_in(run.dir) == []


def test_processes_left_behind_by_a_finished_tool_are_killed(run: Run) -> None:
    assert misbehave(run, "orphan").error is None
    assert processes_in(run.dir) == []


def test_memory_watchdog(run: Run) -> None:
    outcome = misbehave(run, "allocate", memory=100 * 1024 * 1024)
    assert outcome.error == "memory-limit"
    assert processes_in(run.dir) == []


@pytest.mark.parametrize(
    ("action", "code"),
    [
        ("crash", "conversion-failed"),
        ("raise", "conversion-failed"),
        ("no-output", "conversion-failed"),
        ("symlink", "conversion-failed"),
        ("big-file", "conversion-failed"),
        ("flood", "conversion-failed"),
        ("error", "no-tables-found"),
    ],
)
def test_failures_become_codes(run: Run, action: str, code: str) -> None:
    outcome = misbehave(run, action)
    assert outcome.error == code
    assert "secret detail" not in repr(outcome)


def test_unexpected_exception_is_reported_by_type_only(run: Run) -> None:
    assert misbehave(run, "raise").exception == "RuntimeError"


def test_too_many_pages(run: Run) -> None:
    outcome = run("probe-echo", make_pdf(101))
    assert outcome.error == "too-many-pages"
    assert outcome.details == {"pages": 101, "maxPages": 100}


def test_unreadable_pdf(run: Run) -> None:
    assert run("probe-echo", b"%PDF-1.7\n" + b"garbage" * 50).error == "corrupt-file"


def test_encrypted_pdf(run: Run) -> None:
    data = encrypted_pdf(user="open-sesame")
    assert run("probe-echo", data).error == "encrypted-pdf"
    assert run("probe-echo", data, password="nope").error == "wrong-password"
    assert run("probe-echo", data, password="open-sesame").error is None
    assert run("probe-echo", encrypted_pdf(user="")).error is None


def test_page_check_has_its_own_timeout(run: Run) -> None:
    started = time.monotonic()
    # Rebuilding the cross-reference table of this file takes far longer than allowed.
    slow = b"%PDF-1.7\n" + b"1 0 obj\n<< /A 1 >>\nendobj\n" * 600_000
    outcome = run("probe-echo", slow, inspect_timeout=0.05)
    assert outcome.error == "job-timeout"
    assert time.monotonic() - started < 5


@pytest.mark.needs_seccomp
def test_archives_are_inflated_in_the_child(run: Run) -> None:
    assert run("probe-strict", make_docx(), file_type="docx").error is None
    bomb = make_docx({"word/x.xml": b"\0" * 110_000_000})
    assert len(bomb) < 200_000
    outcome = run("probe-strict", bomb, file_type="docx")
    assert outcome.error == "archive-too-large"


@pytest.mark.needs_seccomp
def test_probe_reports_that_isolation_works() -> None:
    assert asyncio.run(probe_network_isolation())
