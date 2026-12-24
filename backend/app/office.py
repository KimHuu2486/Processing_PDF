"""Office files to PDF with LibreOffice. Shared by the three tools."""

import subprocess
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from app.errors import ToolError
from app.tool import ToolContext

SOFFICE = "/usr/bin/soffice"
# Named explicitly, so that the content cannot choose another import filter.
_IMPORT_FILTERS = {
    "docx": "MS Word 2007 XML",
    "xlsx": "Calc MS Excel 2007 XML",
    "pptx": "Impress MS PowerPoint 2007 XML",
}
_EXPORT_FILTERS = {
    "docx": "writer_pdf_Export",
    "xlsx": "calc_pdf_Export",
    "pptx": "impress_pdf_Export",
}
_SCRIPTING = "/org.openoffice.Office.Common/Security/Scripting"
_SETTINGS: tuple[tuple[str, str, str], ...] = (
    (_SCRIPTING, "MacroSecurityLevel", "3"),
    (_SCRIPTING, "DisableMacrosExecution", "true"),
    # Not DisableActiveContent: it also drops every chart. What else it stops, embedded
    # objects and DDE, is refused or removed by ooxml.py.
    (_SCRIPTING, "DisablePythonRuntime", "true"),
    (_SCRIPTING, "DisableOLEAutomation", "true"),
    (_SCRIPTING, "CheckDocumentEvents", "true"),
    (_SCRIPTING, "BlockUntrustedRefererLinks", "true"),
    ("/org.openoffice.Office.Writer/Content/Update", "Link", "0"),  # never
    ("/org.openoffice.Office.Calc/Content/Update", "Link", "2"),  # never
    ("/org.openoffice.Office.Calc/Formula/Load", "OOXMLRecalcMode", "1"),  # never
)


def write_profile(profile: Path, vietnamese: bool) -> None:
    """A new LibreOffice profile that runs and loads nothing."""
    items = [
        f'<item oor:path="{path}"><prop oor:name="{name}" oor:op="fuse">'
        f"<value>{escape(value)}</value></prop></item>"
        for path, name, value in _SETTINGS
    ]
    if vietnamese:
        # Caladea, which has the widths of Cambria, lacks Vietnamese letters. Mixing two
        # fonts within a word looks bad and breaks searching and copying in the PDF.
        table = "/org.openoffice.Office.Common/Font/Substitution"
        pairs = "".join(
            f'<prop oor:name="{name}" oor:op="fuse"><value>{value}</value></prop>'
            for name, value in {
                "ReplaceFont": "Cambria",
                "SubstituteFont": "Liberation Serif",
                "Always": "true",
                "OnScreenOnly": "false",
            }.items()
        )
        items += [
            f'<item oor:path="{table}"><prop oor:name="Replacement" oor:op="fuse">'
            "<value>true</value></prop></item>",
            f'<item oor:path="{table}/FontPairs"><node oor:name="_0" oor:op="replace">'
            f"{pairs}</node></item>",
        ]
    folder = profile / "user"
    folder.mkdir(parents=True)
    (folder / "registrymodifications.xcu").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<oor:items xmlns:oor="http://openoffice.org/2001/registry" '
        'xmlns:xs="http://www.w3.org/2001/XMLSchema" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n'
        + "\n".join(items)
        + "\n</oor:items>\n"
    )


def convert(source: Path, file_type: str, profile: Path, folder: Path) -> Path:
    """Run LibreOffice. The runner stops it when it takes too long."""
    subprocess.run(  # noqa: S603 - fixed program, no user input in the arguments
        [
            SOFFICE,
            "--headless",
            "--norestore",
            "--nologo",
            "--nodefault",
            "--nolockcheck",
            f"-env:UserInstallation={profile.as_uri()}",
            f"--infilter={_IMPORT_FILTERS[file_type]}",
            "--convert-to",
            f"pdf:{_EXPORT_FILTERS[file_type]}",
            "--outdir",
            str(folder),
            str(source),
        ],
        cwd=folder,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    # The exit code is 0 even when nothing was converted.
    return folder / f"{source.stem}.pdf"


def run(ctx: ToolContext) -> dict[str, Any]:
    from app import ooxml

    source = ctx.work_dir / f"document{ctx.file_type.extension}"
    prepared = ooxml.prepare(
        ctx.input_path,
        source,
        ctx.file_type,
        fit_to_width=getattr(ctx.options, "fitToWidth", False),
    )
    if prepared.slides:
        ctx.check_pages(prepared.slides)
    ctx.stage("processing")
    profile = ctx.work_dir / "profile"
    write_profile(profile, prepared.vietnamese)
    result = convert(source, ctx.file_type.id, profile, ctx.work_dir)
    if not result.is_file():
        raise ToolError("conversion-failed")
    result.rename(ctx.output_path)
    return {"pages": _check_pages(ctx), "removed": dict(prepared.removed)}


def _check_pages(ctx: ToolContext) -> int:
    # Loaded only now, so that it does not take memory next to LibreOffice.
    import pikepdf

    from app import pdf as tools

    try:
        with pikepdf.open(ctx.output_path) as pdf:
            pages = len(pdf.pages)
    except pikepdf.PdfError as error:
        raise ToolError("validation-failed") from error
    if pages == 0:
        raise ToolError("conversion-failed", {"reason": "empty"})
    ctx.check_pages(pages)
    tools.check_output(ctx, pages)
    ctx.pages = pages
    return pages
