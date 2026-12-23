"""Temporary directories: one per job, private, under a single root."""

import os
import re
import shutil
import stat
from collections.abc import Container
from pathlib import Path

_NAME = re.compile(r"job-[0-9a-f]{32}")


class WorkspaceError(RuntimeError):
    pass


class Workspace:
    def __init__(self, root: Path) -> None:
        self._root = root

    def open(self) -> None:
        """Create or take over the root and delete what an earlier run left."""
        self._root.mkdir(mode=0o700, parents=True, exist_ok=True)
        info = self._root.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid():
            raise WorkspaceError("the work directory must be a real directory of this user")
        self._root.chmod(0o700)
        self.sweep(())

    def create(self, job_id: str) -> Path:
        path = self._root / f"job-{job_id}"
        path.mkdir(mode=0o700)
        return path

    def sweep(self, active: Container[str]) -> int:
        """Delete job directories that no active job owns. Other names are left alone."""
        removed = 0
        for entry in self._root.iterdir():
            if _NAME.fullmatch(entry.name) and entry.name.removeprefix("job-") not in active:
                remove(entry)
                removed += 1
        return removed


def remove(directory: Path) -> None:
    def make_writable(_: object, path: str, __: BaseException) -> None:
        # A tool may leave directories without write permission.
        parent = Path(path).parent
        if parent.is_relative_to(directory):
            parent.chmod(0o700)
        if Path(path).is_dir() and not Path(path).is_symlink():
            Path(path).chmod(0o700)
            shutil.rmtree(path, ignore_errors=True)
        else:
            Path(path).unlink(missing_ok=True)

    if directory.exists():
        shutil.rmtree(directory, onexc=make_writable)
