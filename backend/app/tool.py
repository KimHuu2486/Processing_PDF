"""The interface that every tool module implements.

A tool is one module in ``app/tools`` that defines ``TOOL``. The module is
imported by the API process for its declaration and by the child process for
its entry point, so parsers must be imported inside the entry point.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

from app.errors import ToolError
from app.filetypes import FileType

MIB = 1024 * 1024
Stage = Literal["starting", "checking", "processing", "validating"]


class NoOptions(BaseModel):
    """Options base class: unknown names are rejected."""

    model_config = ConfigDict(extra="forbid", frozen=True)


@dataclass(frozen=True)
class ToolLimits:
    max_bytes: int = 20 * MIB
    max_pages: int | None = 100
    timeout_seconds: float = 60
    cpu_seconds: int = 60
    address_space_bytes: int | None = 1024 * MIB
    """RLIMIT_AS. Set to None for programs that reserve much more than they use."""


@dataclass(frozen=True)
class Output:
    filename: str
    media_type: str


@dataclass
class ToolContext:
    """What an entry point receives. All files stay inside ``work_dir``."""

    input_path: Path
    output_path: Path
    work_dir: Path
    file_type: FileType
    options: Any
    password: str | None
    limits: ToolLimits
    pages: int | None
    _report_stage: Callable[[Stage], None] = field(repr=False)

    def stage(self, stage: Stage) -> None:
        """Announce the current stage. There are no percentages."""
        self._report_stage(stage)

    def check_pages(self, pages: int) -> None:
        if self.limits.max_pages is not None and pages > self.limits.max_pages:
            raise ToolError("too-many-pages", {"pages": pages, "maxPages": self.limits.max_pages})


@dataclass(frozen=True)
class Tool:
    id: str
    capabilities: tuple[int, ...]
    accepts: tuple[FileType, ...]
    output: Output
    run: Callable[[ToolContext], dict[str, Any]]
    """Child entry point. Writes ``output_path`` and returns a JSON report."""
    options: type[NoOptions] = NoOptions
    limits: ToolLimits = ToolLimits()
    accepts_password: bool = False
    tolerates_damage: bool = False
    """Run even when the page count of a damaged PDF cannot be read."""
    network_isolation: Literal["required", "preferred"] = "required"
    """With "required" the tool is unavailable when seccomp is. Use "preferred"
    only for engines that cannot open network connections by themselves."""
    module: str = ""
    """Filled in by the registry."""
