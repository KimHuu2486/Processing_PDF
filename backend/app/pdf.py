"""Shared pikepdf helpers for tool entry points. Never import this in the API process."""

import hashlib
import io
import re
import shutil
import zlib
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import pikepdf
from pikepdf import Array, Dictionary, Name, Object, Pdf, Stream

from app.errors import ToolError
from app.tool import ToolContext

_OBJECT = re.compile(rb"(?<!\d)(\d{1,7})[ \t\r\n]+(\d{1,5})[ \t\r\n]+obj\b")
_PAGE = re.compile(rb"/Type\s*/Page(?![A-Za-z])")
_CHUNK = 1024 * 1024


@contextmanager
def readable() -> Iterator[None]:
    """Turn parser failures into codes. Messages are dropped: they contain paths."""
    try:
        yield
    except pikepdf.PasswordError as error:
        raise ToolError("encrypted-pdf") from error
    except (pikepdf.PdfError, pikepdf.DataDecodingError) as error:
        raise ToolError("corrupt-file") from error


@contextmanager
def open_input(ctx: ToolContext) -> Iterator[Pdf]:
    with readable(), pikepdf.open(ctx.input_path, password=ctx.password or "") as pdf:
        yield pdf


def is_damaged(pdf: Pdf) -> bool:
    """Whether reading the structure needed corrections so far."""
    return bool(pdf.get_warnings())


def save(pdf: Pdf, path: Path, **options: Any) -> None:
    """Write the document, keeping its encryption and its restrictions."""
    # Recovered files can lack /Size, and the writer updates it only if it exists.
    pdf.trailer.Size = 1
    pdf.save(path, encryption=pdf.is_encrypted, **options)


def save_small(pdf: Pdf, path: Path) -> None:
    """Write the document as compactly as possible without losing anything."""
    pdf.remove_unreferenced_resources()
    pikepdf.settings.set_flate_compression_level(9)
    save(
        pdf,
        path,
        compress_streams=True,
        recompress_flate=True,
        object_stream_mode=pikepdf.ObjectStreamMode.generate,
    )


def keep_smaller(ctx: ToolContext) -> dict[str, Any]:
    """Return the input byte for byte unless the output is smaller. Signatures stay valid then."""
    before = ctx.input_path.stat().st_size
    after = ctx.output_path.stat().st_size
    changed = after < before
    if not changed:
        shutil.copyfile(ctx.input_path, ctx.output_path)
    return {"changed": changed, "inputBytes": before, "outputBytes": min(before, after)}


def signatures(pdf: Pdf) -> list[Object]:
    """Signature fields that hold a signature."""
    form = pdf.Root.get(Name.AcroForm)
    fields = form.get(Name.Fields) if isinstance(form, Dictionary) else None
    pending = list(fields) if isinstance(fields, Array) else []
    seen: set[tuple[int, int]] = set()
    found: list[Object] = []
    while pending:
        field = pending.pop()
        if not isinstance(field, Dictionary) or (field.is_indirect and field.objgen in seen):
            continue
        seen.add(field.objgen)
        if field.get(Name.FT) == Name.Sig and Name.V in field:
            found.append(field)
        kids = field.get(Name.Kids)
        if isinstance(kids, Array):
            pending.extend(kids)
    return found


def content_streams(page: Object) -> list[Stream]:
    contents = page.get(Name.Contents)
    parts = list(contents) if isinstance(contents, Array) else [contents]
    return [part for part in parts if isinstance(part, Stream)]


def content_digests(pdf: Pdf) -> list[bytes]:
    """One digest of the decoded content per page, to compare two versions."""
    digests = []
    for page in pdf.pages:
        digest = hashlib.sha256()
        for part in content_streams(page.obj):
            try:
                digest.update(part.read_bytes())
            except pikepdf.PdfError:
                digest.update(part.read_raw_bytes())
        digests.append(digest.digest())
    return digests


def check_output(ctx: ToolContext, pages: int, digests: list[bytes] | None = None) -> None:
    """Reopen the result and refuse it when it is damaged or incomplete."""
    ctx.stage("validating")
    try:
        with pikepdf.open(ctx.output_path, password=ctx.password or "") as pdf:
            valid = (
                len(pdf.pages) == pages
                and not pdf.check_pdf_syntax()
                and (digests is None or content_digests(pdf) == digests)
                and not pdf.get_warnings()
            )
    except pikepdf.PdfError as error:
        raise ToolError("validation-failed") from error
    if not valid:
        raise ToolError("validation-failed")


def rebuild_page_tree(data: bytes) -> bytes | None:
    """Give a file whose page tree is unreadable a new one.

    Collects the page objects that are stored uncompressed and appends a new
    page tree, catalog and cross-reference table. The order is the order in the
    file. Returns None when no page object can be found.
    """
    if b"/Encrypt" in data:
        return None
    matches = list(_OBJECT.finditer(data))
    if not matches:
        return None
    ends = [match.start() for match in matches[1:]] + [len(data)]
    offsets: dict[int, tuple[int, int]] = {}
    pages: dict[int, int] = {}
    for match, end in zip(matches, ends, strict=True):
        number, generation = int(match[1]), int(match[2])
        if number == 0 or generation > 65535:
            continue
        # A later definition replaces an earlier one.
        offsets[number] = (match.start(), generation)
        pages.pop(number, None)
        body = data[match.end() : min(end, match.end() + 64 * 1024)].partition(b"stream")[0]
        if _PAGE.search(body):
            pages[number] = generation
    if not pages:
        return None

    output = io.BytesIO()
    output.write(data + b"\n")
    tree = max(offsets) + 1
    kids = b" ".join(b"%d %d R" % item for item in pages.items())
    offsets[tree] = (output.tell(), 0)
    output.write(b"%d 0 obj\n<< /Type /Pages /Count %d /Kids [ " % (tree, len(pages)))
    output.write(kids + b" ] >>\nendobj\n")
    offsets[tree + 1] = (output.tell(), 0)
    output.write(b"%d 0 obj\n<< /Type /Catalog /Pages %d 0 R >>\nendobj\n" % (tree + 1, tree))
    start = output.tell()
    output.write(b"xref\n0 1\n0000000000 65535 f \n")
    for number, (offset, generation) in sorted(offsets.items()):
        output.write(b"%d 1\n%010d %05d n \n" % (number, offset, generation))
    output.write(b"trailer\n<< /Size %d /Root %d 0 R >>\n" % (tree + 2, tree + 1))
    output.write(b"startxref\n%d\n%%%%EOF\n" % start)
    return output.getvalue()


def complete_instructions(pdf: Pdf, content: bytes) -> bytes:
    """Drop an instruction that was cut off at the end of page content."""
    try:
        parsed = pikepdf.parse_content_stream(pdf.make_stream(content))
        return pikepdf.unparse_content_stream(parsed)
    except pikepdf.PdfError:
        return b""


def inflates(raw: bytes) -> bool:
    """Whether a Flate stream is complete, without keeping its content."""
    inflater = zlib.decompressobj()
    pending = raw
    try:
        while pending and not inflater.eof:
            inflater.decompress(pending, _CHUNK)
            pending = inflater.unconsumed_tail
    except zlib.error:
        return False
    return inflater.eof


def salvage(raw: bytes, limit: int) -> bytes:
    """What can be inflated from the start of a damaged Flate stream."""
    inflater = zlib.decompressobj()
    output = bytearray()
    try:
        # Small steps, because an error discards the output of the whole step.
        for index in range(0, len(raw), 64):
            output += inflater.decompress(raw[index : index + 64], limit - len(output))
            if len(output) >= limit:
                break
    except zlib.error:
        pass
    return bytes(output)
