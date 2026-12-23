"""The verdict, without veraPDF itself."""

import subprocess
from pathlib import Path
from typing import Any

import pytest

from app import verapdf
from app.errors import ToolError


def answer(monkeypatch: pytest.MonkeyPatch, code: int, text: str) -> None:
    def run(*_: Any, **__: Any) -> subprocess.CompletedProcess[str]:
        return subprocess.CompletedProcess([], code, text, "")

    monkeypatch.setattr(subprocess, "run", run)


def test_pass(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    file = tmp_path / "a.pdf"
    answer(monkeypatch, 0, f"PASS {file} 2b\n")
    assert verapdf.failed_rules(file, tmp_path) == []


@pytest.mark.parametrize(
    ("code", "text"),
    [(0, ""), (0, "PASS other.pdf 2b\n"), (1, "PASS {file} 2b\n"), (0, "PASS {file} 1b\n"),
     (7, "{file} does not appear to be a valid PDF"), (0, "FAIL {file} 2b\n")],
)  # fmt: skip
def test_anything_unclear_is_no_pass(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, code: int, text: str
) -> None:
    file = tmp_path / "a.pdf"
    answer(monkeypatch, code, text.replace("{file}", str(file)))
    with pytest.raises(ToolError, match="conversion-failed"):
        verapdf.failed_rules(file, tmp_path)


def test_rules(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    file = tmp_path / "a.pdf"
    answer(monkeypatch, 1, f"FAIL {file} 2b\n  FAIL 6.2.4.3-2\n  FAIL 6.1.3-1\n  FAIL 6.1.3-1\n")
    assert verapdf.failed_rules(file, tmp_path) == ["6.1.3-1", "6.2.4.3-2"]
