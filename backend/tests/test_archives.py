import io
import struct
import zipfile
from pathlib import Path

import pytest

from app.archives import ArchiveLimits, check_archive
from app.errors import ToolError
from app.filetypes import DOCX

LIMITS = ArchiveLimits(max_entries=20, max_inflated_bytes=1_000_000)


def build(path: Path, entries: dict[str, bytes], **kwargs: int) -> Path:
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<w:document/>")
        for name, data in entries.items():
            archive.writestr(name, data)
    return path


def code_for(path: Path, limits: ArchiveLimits = LIMITS) -> tuple[str, object]:
    with pytest.raises(ToolError) as caught:
        check_archive(path, limits, DOCX)
    return caught.value.code, (caught.value.details or {}).get("reason")


def test_accepts_an_ordinary_document(tmp_path: Path) -> None:
    check_archive(build(tmp_path / "a", {"word/media/a.png": b"x" * 5000}), LIMITS, DOCX)


def test_rejects_a_bomb_by_inflated_size(tmp_path: Path) -> None:
    path = build(tmp_path / "a", {"word/x.xml": b"\0" * 5_000_000})
    assert path.stat().st_size < 20_000
    assert code_for(path)[0] == "archive-too-large"


def test_rejects_a_bomb_that_declares_a_small_size(tmp_path: Path) -> None:
    path = build(tmp_path / "a", {"word/x.xml": b"\0" * 5_000_000})
    data = path.read_bytes()
    lied = data.replace(struct.pack("<L", 5_000_000), struct.pack("<L", 10))
    assert lied != data
    path.write_bytes(lied)
    assert code_for(path)[0] == "archive-too-large"


def test_rejects_a_small_entry_whose_size_is_wrong(tmp_path: Path) -> None:
    path = build(tmp_path / "a", {"word/x.xml": b"a" * 54_321})
    path.write_bytes(path.read_bytes().replace(struct.pack("<L", 54_321), struct.pack("<L", 10)))
    assert code_for(path) == ("corrupt-file", "size-mismatch")


def test_rejects_too_many_entries(tmp_path: Path) -> None:
    path = build(tmp_path / "a", {f"word/{i}.xml": b"x" for i in range(30)})
    assert code_for(path)[0] == "archive-too-large"


@pytest.mark.parametrize(
    "name", ["../../etc/cron.d/x", "/etc/passwd", "word/../../x", "C:/x", "word\\..\\x"]
)
def test_rejects_unsafe_paths(tmp_path: Path, name: str) -> None:
    assert code_for(build(tmp_path / "a", {name: b"x"})) == ("corrupt-file", "unsafe-path")


def test_rejects_symlinks(tmp_path: Path) -> None:
    path = build(tmp_path / "a", {})
    info = zipfile.ZipInfo("word/link")
    info.external_attr = 0o120777 << 16
    with zipfile.ZipFile(path, "a") as archive:
        archive.writestr(info, "/etc/passwd")
    assert code_for(path) == ("corrupt-file", "unsafe-path")


def test_rejects_nested_archives_whatever_their_name(tmp_path: Path) -> None:
    inner = io.BytesIO()
    with zipfile.ZipFile(inner, "w") as archive:
        archive.writestr("a", "b")
    path = build(tmp_path / "a", {"word/media/photo.png": inner.getvalue()})
    assert code_for(path) == ("corrupt-file", "nested-archive")


def test_rejects_a_zip_without_the_expected_parts(tmp_path: Path) -> None:
    path = tmp_path / "a"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("hello.txt", "x")
    assert code_for(path)[0] == "type-mismatch"


def test_rejects_garbage_with_a_zip_signature(tmp_path: Path) -> None:
    path = tmp_path / "a"
    path.write_bytes(b"PK\x03\x04" + b"junk" * 50)
    assert code_for(path)[0] == "corrupt-file"
