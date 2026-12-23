"""Runs the real server with the probe tools added."""

import os

from app.__main__ import serve
from app.registry import Registry
from app.settings import Settings

if __name__ == "__main__":
    tools = Registry.discover("app.tools").merged_with(Registry.discover("tests.probe_tools"))
    serve(Settings.from_env(os.environ), tools)
