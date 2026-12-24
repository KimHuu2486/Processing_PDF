import subprocess
import sys

import pytest

from app.registry import Registry, RegistryError


def test_discovers_every_module_in_the_package() -> None:
    registry = Registry.discover("tests.probe_tools")
    assert "probe-echo" in registry.tools
    assert registry.tools["probe-echo"].module == "tests.probe_tools.echo"


def test_rejects_duplicate_ids() -> None:
    first = Registry.discover("tests.probe_tools")
    with pytest.raises(RegistryError, match="probe-echo"):
        first.merged_with(first)


def test_discovery_does_not_load_a_parser_into_the_api_process() -> None:
    script = (
        "import sys; from app.registry import Registry; Registry.discover('app.tools');"
        "print([m for m in ('pikepdf', 'PIL', 'lxml', 'numpy', 'pdfplumber', 'pypdfium2',"
        " 'docx', 'openpyxl') if m in sys.modules])"
    )
    result = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True)
    assert result.stdout.strip() == "[]", result.stderr
