"""Runs a Python command in an environment without Landlock.

python no_landlock.py -m module
"""

import errno
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.sandbox import LANDLOCK_CREATE_RULESET, Deny, install_filter

if not install_filter([Deny(LANDLOCK_CREATE_RULESET, errno.ENOSYS)]):
    sys.exit("this machine has no seccomp to begin with")
os.execv(sys.executable, [sys.executable, *sys.argv[1:]])
