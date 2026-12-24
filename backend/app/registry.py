"""Finds the tool modules. Adding a tool does not change this file."""

import importlib
import pkgutil
import re
from collections.abc import Mapping
from dataclasses import dataclass, replace
from types import MappingProxyType

from app.tool import Tool

_ID = re.compile(r"[a-z][a-z0-9-]{0,40}")


class RegistryError(RuntimeError):
    pass


@dataclass(frozen=True)
class Registry:
    tools: Mapping[str, Tool]

    @classmethod
    def of(cls, tools: list[Tool]) -> "Registry":
        found: dict[str, Tool] = {}
        for tool in tools:
            if not _ID.fullmatch(tool.id) or not tool.accepts:
                raise RegistryError(f"invalid tool declaration in {tool.module}")
            if tool.id in found:
                raise RegistryError(f"{tool.id} is declared twice")
            found[tool.id] = tool
        return cls(MappingProxyType(dict(sorted(found.items()))))

    @classmethod
    def discover(cls, package: str) -> "Registry":
        """Load ``TOOL`` from every public module of a package."""
        tools = []
        for info in pkgutil.iter_modules(importlib.import_module(package).__path__):
            if info.name.startswith("_"):
                continue
            name = f"{package}.{info.name}"
            tool = getattr(importlib.import_module(name), "TOOL", None)
            if not isinstance(tool, Tool):
                raise RegistryError(f"{name} does not define TOOL")
            tools.append(replace(tool, module=name))
        return cls.of(tools)

    def merged_with(self, other: "Registry") -> "Registry":
        return Registry.of([*self.tools.values(), *other.tools.values()])
