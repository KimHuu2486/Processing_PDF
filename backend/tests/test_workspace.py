import errno
import os
from pathlib import Path

import pytest

from app.workspace import Workspace, open_result


@pytest.fixture
def workspace(tmp_path: Path) -> Workspace:
    item = Workspace(tmp_path / "jobs")
    item.open()
    return item


def test_private_file_has_no_name(tmp_path: Path, workspace: Workspace) -> None:
    with workspace.private_file() as stream:
        stream.write(b"x")
        stream.flush()
        assert os.fstat(stream.fileno()).st_nlink == 0
        assert list((tmp_path / "jobs").iterdir()) == []


def test_private_file_never_gets_a_name_on_other_file_systems(
    tmp_path: Path, workspace: Workspace, monkeypatch: pytest.MonkeyPatch
) -> None:
    def refuse(*_: object) -> int:
        raise OSError(errno.EOPNOTSUPP, "no O_TMPFILE here")

    monkeypatch.setattr("app.workspace.os.open", refuse)
    with workspace.private_file() as stream:
        stream.write(b"x")
        assert "memfd" in os.readlink(f"/proc/self/fd/{stream.fileno()}")
    assert list((tmp_path / "jobs").iterdir()) == []


def test_result_must_be_a_plain_file_with_content(tmp_path: Path) -> None:
    output = tmp_path / "output"
    assert open_result(tmp_path) is None
    output.touch()
    assert open_result(tmp_path) is None
    output.unlink()
    os.mkfifo(output)
    assert open_result(tmp_path) is None
    output.unlink()
    output.symlink_to("/etc/hostname")
    assert open_result(tmp_path) is None
