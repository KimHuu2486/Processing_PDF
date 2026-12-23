"""Runs a Python command in an environment where seccomp filters are refused.

python no_seccomp.py -m module
python no_seccomp.py -c code argument
"""

import errno
import os
import platform
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.sandbox import Deny, install_filter

PRCTL, SECCOMP = {"x86_64": (157, 317), "aarch64": (167, 277)}[platform.machine()]

if not install_filter([Deny(PRCTL, errno.EINVAL, if_arg0=22), Deny(SECCOMP, errno.ENOSYS)]):
    sys.exit("this machine has no seccomp to begin with")
os.execv(sys.executable, [sys.executable, *sys.argv[1:]])
