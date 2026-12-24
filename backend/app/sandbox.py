"""Reduces the rights of the current process. Runs in the child before any parsing.

Uses only the standard library and needs no privileges.
"""

import contextlib
import ctypes
import errno
import os
import platform
import resource
import signal
import socket
import struct
import sys
from dataclasses import dataclass
from pathlib import Path

MIB = 1024 * 1024
MAX_FILE_BYTES = 100 * MIB
MAX_OPEN_FILES = 256

_PR_SET_PDEATHSIG = 1
_PR_SET_DUMPABLE = 4
_PR_SET_SECCOMP = 22
_PR_SET_NO_NEW_PRIVS = 38
_SECCOMP_MODE_FILTER = 2

_RET_ALLOW = 0x7FFF0000
_RET_ERRNO = 0x00050000
_RET_KILL_PROCESS = 0x80000000
_LOAD_WORD = 0x20
_JUMP_EQUAL = 0x15
_JUMP_GREATER_EQUAL = 0x35
_RETURN = 0x06
_OFFSET_NUMBER, _OFFSET_ARCH, _OFFSET_ARG0 = 0, 4, 16
_X32_BIT = 0x40000000

_AUDIT_ARCH = {"x86_64": 0xC000003E, "aarch64": 0xC00000B7}
# Landlock came late enough to have the same numbers everywhere.
LANDLOCK_CREATE_RULESET = 444
_LANDLOCK_ADD_RULE = 445
_LANDLOCK_RESTRICT_SELF = 446
_LANDLOCK_CREATE_RULESET_VERSION = 1
_LANDLOCK_RULE_PATH_BENEATH = 1
_LANDLOCK_SCOPE_ALL = 0b11  # abstract sockets and signals

_EXECUTE, _WRITE_FILE, _READ_FILE, _READ_DIR = 1, 2, 4, 8
_REFER, _TRUNCATE = 1 << 13, 1 << 14
_BASIC_RIGHTS = (1 << 13) - 1
_FILE_RIGHTS = _EXECUTE | _WRITE_FILE | _READ_FILE | _TRUNCATE
_READ = _EXECUTE | _READ_FILE | _READ_DIR
_READABLE = ("/usr", "/lib", "/lib64", "/bin", "/etc", "/opt", "/proc", "/sys",
             "/var/cache/fontconfig", "/var/lib/libreoffice")  # fmt: skip
# LibreOffice insists on a socket here and replaces it when it restarts itself.
# Files cannot be created or read, and nothing of value has a name here.
_SOCKET_DIR = Path("/tmp")  # noqa: S108
_REMOVE_FILE, _MAKE_SOCKET = 1 << 5, 1 << 9
_DEVICES = ("/dev/null", "/dev/zero", "/dev/full", "/dev/random", "/dev/urandom")

SYSCALLS: dict[str, dict[str, int]] = {
    "x86_64": {
        "socket": 41,
        "ptrace": 101,
        "setpgid": 109,
        "setsid": 112,
        "process_vm_readv": 310,
        "process_vm_writev": 311,
        "io_uring_setup": 425,
        "pidfd_getfd": 438,
    },
    "aarch64": {
        "socket": 198,
        "ptrace": 117,
        "setpgid": 154,
        "setsid": 157,
        "process_vm_readv": 270,
        "process_vm_writev": 271,
        "io_uring_setup": 425,
        "pidfd_getfd": 438,
    },
}


@dataclass(frozen=True)
class Deny:
    """Make a system call fail, optionally depending on its first argument."""

    number: int
    error: int
    unless_arg0: int | None = None
    if_arg0: int | None = None


def _prctl(option: int, *arguments: object) -> bool:
    libc = ctypes.CDLL(None, use_errno=True)
    padding = [ctypes.c_ulong(0)] * (4 - len(arguments))
    return bool(libc.prctl(option, *arguments, *padding) == 0)


def _compile(rules: list[Deny], arch: int) -> bytes:
    def op(code: int, jump_true: int, jump_false: int, value: int) -> bytes:
        return struct.pack("=HBBI", code, jump_true, jump_false, value)

    program = [
        op(_LOAD_WORD, 0, 0, _OFFSET_ARCH),
        op(_JUMP_EQUAL, 1, 0, arch),
        op(_RETURN, 0, 0, _RET_KILL_PROCESS),
        op(_LOAD_WORD, 0, 0, _OFFSET_NUMBER),
        # The x32 ABI would reach the same calls under other numbers.
        op(_JUMP_GREATER_EQUAL, 0, 1, _X32_BIT),
        op(_RETURN, 0, 0, _RET_ERRNO | errno.ENOSYS),
    ]
    for rule in rules:
        failure = op(_RETURN, 0, 0, _RET_ERRNO | rule.error)
        expected = rule.unless_arg0 if rule.unless_arg0 is not None else rule.if_arg0
        if expected is None:
            program += [op(_JUMP_EQUAL, 0, 1, rule.number), failure]
            continue
        on_match = (1, 0) if rule.unless_arg0 is not None else (0, 1)
        program += [
            op(_JUMP_EQUAL, 0, 4, rule.number),
            op(_LOAD_WORD, 0, 0, _OFFSET_ARG0),
            op(_JUMP_EQUAL, *on_match, expected),
            failure,
            op(_LOAD_WORD, 0, 0, _OFFSET_NUMBER),
        ]
    program.append(op(_RETURN, 0, 0, _RET_ALLOW))
    return b"".join(program)


class _Program(ctypes.Structure):
    _fields_ = (("length", ctypes.c_ushort), ("filter", ctypes.c_void_p))


def install_filter(rules: list[Deny]) -> bool:
    """Install a seccomp filter for this process and everything it starts."""
    arch = _AUDIT_ARCH.get(platform.machine())
    if arch is None or not _prctl(_PR_SET_NO_NEW_PRIVS, ctypes.c_ulong(1)):
        return False
    code = _compile(rules, arch)
    buffer = ctypes.create_string_buffer(code, len(code))
    program = _Program(len(code) // 8, ctypes.cast(buffer, ctypes.c_void_p).value)
    return _prctl(_PR_SET_SECCOMP, ctypes.c_ulong(_SECCOMP_MODE_FILTER), ctypes.byref(program))


def block_network() -> bool:
    """Allow only local sockets. Return whether the block really works."""
    numbers = SYSCALLS.get(platform.machine())
    if numbers is None:
        return False
    rules = [
        Deny(numbers["socket"], errno.EACCES, unless_arg0=socket.AF_UNIX),
        # io_uring can create sockets without the socket call.
        Deny(numbers["io_uring_setup"], errno.ENOSYS),
        # Leaving the group would escape the kill on timeout and cancellation.
        Deny(numbers["setsid"], errno.EPERM),
        Deny(numbers["setpgid"], errno.EPERM),
        # The API process runs under the same user.
        Deny(numbers["ptrace"], errno.EPERM),
        Deny(numbers["process_vm_readv"], errno.EPERM),
        Deny(numbers["process_vm_writev"], errno.EPERM),
        Deny(numbers["pidfd_getfd"], errno.EPERM),
    ]
    if not install_filter(rules):
        return False
    for family in (socket.AF_INET, socket.AF_INET6):
        try:
            socket.socket(family).close()
        except OSError as error:
            if error.errno == errno.EACCES:
                continue
        return False
    return True


def _landlock(number: int, *arguments: object) -> int:
    libc = ctypes.CDLL(None, use_errno=True)
    return int(libc.syscall(ctypes.c_long(number), *arguments))


def restrict_files(work_dir: Path) -> bool:
    """Limit this process and its children to the job's directory and the programs.

    Best effort, because not every kernel offers Landlock. Documents of others
    are out of reach without it, see app/workspace.py.
    """
    version = _landlock(
        LANDLOCK_CREATE_RULESET,
        None,
        ctypes.c_size_t(0),
        ctypes.c_uint32(_LANDLOCK_CREATE_RULESET_VERSION),
    )
    if version < 1 or not _prctl(_PR_SET_NO_NEW_PRIVS, ctypes.c_ulong(1)):
        return False
    handled = _BASIC_RIGHTS
    if version >= 2:
        handled |= _REFER
    if version >= 3:
        handled |= _TRUNCATE
    attributes = struct.pack("=QQQ", handled, 0, _LANDLOCK_SCOPE_ALL if version >= 6 else 0)
    size = 24 if version >= 6 else 8
    ruleset = _landlock(
        LANDLOCK_CREATE_RULESET, attributes, ctypes.c_size_t(size), ctypes.c_uint32(0)
    )
    if ruleset < 0:
        return False
    try:
        backend = Path(__file__).resolve().parent.parent
        rules: dict[Path, int] = {Path(name): _READ for name in _READABLE}
        rules |= {Path(name): _READ_FILE | _WRITE_FILE for name in _DEVICES}
        # The interpreter and its packages can be installed elsewhere.
        rules |= {Path(name): _READ for name in (sys.prefix, sys.base_prefix)}
        rules |= {backend: _READ_DIR, backend / "app": _READ, backend / "tests": _READ}
        rules[_SOCKET_DIR] = _MAKE_SOCKET | _REMOVE_FILE
        rules[work_dir] = handled
        for path, rights in rules.items():
            if path.exists() and not _allow(ruleset, path, rights & handled):
                return False
        return _landlock(_LANDLOCK_RESTRICT_SELF, ctypes.c_int(ruleset), ctypes.c_uint32(0)) == 0
    finally:
        os.close(ruleset)


def _allow(ruleset: int, path: Path, rights: int) -> bool:
    descriptor = os.open(path, os.O_PATH | os.O_CLOEXEC)
    try:
        if not path.is_dir():
            rights &= _FILE_RIGHTS
        rule = struct.pack("=Qi", rights, descriptor)
        return (
            _landlock(
                _LANDLOCK_ADD_RULE,
                ctypes.c_int(ruleset),
                ctypes.c_int(_LANDLOCK_RULE_PATH_BENEATH),
                rule,
                ctypes.c_uint32(0),
            )
            == 0
        )
    finally:
        os.close(descriptor)


def remove_sockets() -> None:
    """Delete the names that LibreOffice left. Called by the API process."""
    for path in _SOCKET_DIR.glob(f"OSL_PIPE_{os.getuid()}_SingleOfficeIPC_*"):
        with contextlib.suppress(OSError):
            if path.is_socket():
                path.unlink()


def limit_resources(cpu_seconds: int, address_space_bytes: int | None) -> None:
    os.setpriority(os.PRIO_PROCESS, 0, 19)
    # Best effort: some container runtimes hide these files.
    with contextlib.suppress(OSError):
        Path("/proc/self/oom_score_adj").write_text("1000")
    limits = {
        resource.RLIMIT_CORE: 0,
        resource.RLIMIT_CPU: cpu_seconds,
        resource.RLIMIT_FSIZE: MAX_FILE_BYTES,
        resource.RLIMIT_NOFILE: MAX_OPEN_FILES,
    }
    if address_space_bytes is not None:
        limits[resource.RLIMIT_AS] = address_space_bytes
    for kind, value in limits.items():
        hard = resource.getrlimit(kind)[1]
        if hard != resource.RLIM_INFINITY:
            value = min(value, hard)
        resource.setrlimit(kind, (value, value))


def die_with_parent(parent_pid: int) -> None:
    _prctl(_PR_SET_PDEATHSIG, ctypes.c_ulong(signal.SIGKILL))
    if os.getppid() != parent_pid:
        os._exit(1)


def hide_memory_from_children() -> None:
    """Stop processes of the same user from reading this process's memory."""
    _prctl(_PR_SET_DUMPABLE, ctypes.c_ulong(0))
