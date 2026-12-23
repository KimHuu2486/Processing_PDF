"""Asks veraPDF whether a file is valid PDF/A-2b. Never import this in the API process."""

import re
import subprocess
from pathlib import Path

from app.errors import ToolError

_JAVA = "/opt/java/bin/java"
_LIBRARY = "/opt/verapdf/bin/*"
_MAIN = "org.verapdf.apps.GreenfieldCliWrapper"
FLAVOUR = "2b"
STANDARD = "PDF/A-2b"
# The start of Java takes most of the time. One collector thread and the first
# compiler alone halve it, and the small heap is enough for the largest input.
_FLAGS = (
    "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:-UsePerfData", "-Xshare:auto",
    "-Xmx160m", "-Xss1m", "-Djava.awt.headless=true",
)  # fmt: skip
_RULE = re.compile(r"^\s+FAIL (\S+)$", re.MULTILINE)


def failed_rules(path: Path, work_dir: Path) -> list[str]:
    """An empty list means that veraPDF said "pass". Anything unclear is an error."""
    result = subprocess.run(  # noqa: S603 - fixed program and arguments
        [
            _JAVA,
            *_FLAGS,
            f"-Djava.io.tmpdir={work_dir}",
            f"-Duser.home={work_dir}",
            "-cp",
            _LIBRARY,
            _MAIN,
            "-f",
            FLAVOUR,
            "--format",
            "text",
            "-v",
            "--nonpdfext",
            str(path),
        ],
        cwd=work_dir,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        check=False,
    )
    verdict = result.stdout.splitlines()[0] if result.stdout else ""
    if result.returncode == 0 and verdict == f"PASS {path} {FLAVOUR}":
        return []
    rules = sorted(set(_RULE.findall(result.stdout)))
    if result.returncode == 1 and verdict == f"FAIL {path} {FLAVOUR}" and rules:
        return rules
    raise ToolError("conversion-failed", {"reason": "no-verdict"})
