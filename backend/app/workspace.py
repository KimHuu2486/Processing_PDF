"""Temporary files.

Tools run under the same user as the service, so access rights cannot keep them
away from the documents of others. Documents that wait, and results, therefore
have no name: they exist only as open files of the API process, whose /proc
entries are closed to other processes. Only the running job has a directory.
"""

import errno
import os
import re
import shutil
import stat
from collections.abc import Container
from pathlib import Path
from typing import BinaryIO

_NAME = re.compile(r"job-[0-9a-f]{32}")
_NO_TMPFILE = {errno.EOPNOTSUPP, errno.EISDIR, errno.ENOENT, errno.EINVAL}
_CHUNK = 1024 * 1024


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

    def directory(self, job_id: str) -> Path:
        """Where the job will run. Created by ``place_input``."""
        return self._root / f"job-{job_id}"

    def private_file(self) -> BinaryIO:
        """A new file that never has a name."""
        try:
            # O_EXCL: it cannot be given a name later either.
            flags = os.O_TMPFILE | os.O_EXCL | os.O_RDWR | os.O_CLOEXEC
            descriptor = os.open(self._root, flags, 0o600)
        except OSError as error:
            if error.errno not in _NO_TMPFILE:
                raise
            # Creating and unlinking would leave a moment in which a tool can open it.
            descriptor = os.memfd_create("document", os.MFD_CLOEXEC)
        return os.fdopen(descriptor, "w+b")

    def sweep(self, active: Container[str]) -> int:
        """Delete job directories that no active job owns. Other names are left alone."""
        removed = 0
        for entry in self._root.iterdir():
            if _NAME.fullmatch(entry.name) and entry.name.removeprefix("job-") not in active:
                remove(entry)
                removed += 1
        return removed


def place_input(source: BinaryIO, directory: Path) -> None:
    """Give the job that starts now its directory and its input."""
    directory.mkdir(mode=0o700)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW | os.O_CLOEXEC
    with os.fdopen(os.open(directory / "input", flags, 0o600), "wb") as target:
        source.seek(0)
        shutil.copyfileobj(source, target, _CHUNK)


def open_result(directory: Path) -> BinaryIO | None:
    """Open what the tool wrote. The tool must have ended and is not trusted.

    Refuses links, and files with a second name, which would outlive the job.
    """
    try:
        flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC
        stream = os.fdopen(os.open(directory / "output", flags), "rb")
    except OSError:
        return None
    info = os.fstat(stream.fileno())
    if stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size > 0:
        return stream
    stream.close()
    return None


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
