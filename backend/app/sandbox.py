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
