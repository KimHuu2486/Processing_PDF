# Dependencies and licences

Evidence labels: **[M]** measured in this evaluation, **[D]** documented by the linked primary source, **[A]** assumption or engineering judgement. Versions and dates were read from PyPI, npm, GitHub and Docker Hub on 2026-12-23. Licence interpretation is engineering guidance, not legal advice.

## Decisions

1. **Keep PyMuPDF, pdf2docx and Ghostscript out.** Every job they were candidates for has a permissive or weak-copyleft replacement below, which allows the MIT licence of this repository.
2. **PyMuPDF also breaks the no-AI rule.** The 2.3 wheel contains ONNX layout and table models and requires `onnxruntime` [M].
3. **Replace `pdf-lib` with `@cantoo/pdf-lib` + `@cantoo/fontkit`.** The original has had no release since 2021. The fork passed the existing type check and all 90 unit tests unchanged [M], and adds AES-256 and PDF/A metadata.
4. **Embed Be Vietnam Pro, not Noto Sans**, with `subset: true` and **no `features` option**.
5. **Redact by rasterising the affected pages**.
6. **PDF/A = pikepdf preparation + veraPDF verdict**, with a rasterised fallback. No Ghostscript.

## 1. Licences

### Backend

| Library | Version, release | Licence | Footprint | Use | Obligations as a network service | Verdict |
|---|---|---|---|---|---|---|
| [qpdf](https://github.com/qpdf/qpdf) | 12.4.4, 2026-12-20 | Apache-2.0 | Bundled in pikepdf wheel | Structure, crypto, linearize | Notices when distributed | Use through pikepdf |
| [pikepdf](https://pypi.org/project/pikepdf/) | 10.18.5, 2026-12-18 | MPL-2.0 | 2.7 MB wheel | Core backend engine, sanitize, PDF/A | Publish changes to pikepdf's own files if distributed; does not reach our code | **Adopt** |
| [Ghostscript](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases) | 10.08.1, 2026-12-09 | AGPL-3.0 or commercial | System package | Compress, grayscale, PDF/A | See AGPL section | **Reject** |
| [PyMuPDF](https://pypi.org/project/PyMuPDF/) | 2.3, 2026-12-18 | AGPL-3.0 or commercial | 69 MB wheel + onnxruntime | Redaction, extraction | See AGPL section | **Reject** (licence and AI models) |
| [pdf2docx](https://github.com/ArtifexSoftware/pdf2docx) | 0.5.13, 2026-05-01 | MIT, but requires PyMuPDF | 0.1 MB + PyMuPDF + OpenCV | PDF to DOCX | Inherits PyMuPDF's | **Reject**; README says it is no longer maintained |
| [pdfplumber](https://pypi.org/project/pdfplumber/) | 0.11.11, 2026-11-21 | MIT | 0.06 MB | Words, lines, tables | Notices | **Adopt** |
| [pdfminer.six](https://pypi.org/project/pdfminer.six/) | 20260107 | MIT | 6.6 MB | Dependency of pdfplumber (exact pin) | Notices | Transitive |
| [pypdfium2](https://pypi.org/project/pypdfium2/) | 5.16.0, 2026-12-21 | BSD-3-Clause / Apache-2.0 + dependency licences | 4.1 MB | Rendering, page objects | Notices | **Adopt** |
| [LibreOffice](https://www.libreoffice.org/about-us/licenses/) | 26.8.4 upstream; Debian trixie installed 26.8.3 [M] | MPL-2.0, plus third-party parts | 746 MB test image (Writer + Draw + Noto) [M] | Office to PDF | Unmodified separate process: notices | **Adopt** |
| [Pillow](https://pypi.org/project/Pillow/) | 13.0.0, 2026-10-16 | MIT-CMU | 7.1 MB | Image codecs | Notices | **Adopt** |
| [python-docx](https://pypi.org/project/python-docx/) | 1.2.0, 2025-06-16 | MIT | 0.25 MB | DOCX output | Notices | **Adopt** |
| [openpyxl](https://pypi.org/project/openpyxl/) | 3.1.5, 2024-06-28 | MIT | 0.25 MB | XLSX output | Notices | **Adopt**; slow release pace |
| [veraPDF](https://github.com/veraPDF/veraPDF-library#licensing) | CLI 1.30.4, image 2026-12-20 | GPL-3.0+ **or** MPL-2.0+ | 54 MB image, needs Java | PDF/A validation | Choose MPL-2.0; separate process | **Adopt** |
| [poppler-utils](https://poppler.freedesktop.org/) | 26.12.0, 2026-12-03 | GPL-2 or GPL-3 ([Debian copyright](https://metadata.ftp-master.debian.org/changelogs//main/p/poppler/poppler_25.03.0-5+deb13u4_copyright)) | System package | Test-time cross-checks | GPL source offer if the image is distributed | Tests only |

### Frontend

Bundle sizes are minified + gzip from a single-library Vite build [M].

| Library | Version, release | Licence | Size | Verdict |
|---|---|---|---|---|
| [pdf-lib](https://www.npmjs.com/package/pdf-lib) | 1.17.1, 2021-11-06 | MIT | 184 KB | **Replace**; unmaintained, no encryption |
| [@cantoo/pdf-lib](https://www.npmjs.com/package/@cantoo/pdf-lib) | 2.11.1, 2026-09-15 | MIT | 261 KB | **Adopt** |
| [@pdf-lib/fontkit](https://www.npmjs.com/package/@pdf-lib/fontkit) | 1.1.1, 2020-11-28 | MIT | 359 KB | **Do not combine with cantoo**; subsetting crashes |
| [@cantoo/fontkit](https://www.npmjs.com/package/@cantoo/fontkit) | 2.0.12, 2026-09-11 | MIT | 167 KB | **Adopt** |
| [pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist) | 6.2.108 | Apache-2.0; separate licences for its wasm and fonts | existing | Keep; ship its `LICENSE_*` files |
| [fflate](https://www.npmjs.com/package/fflate) | 0.8.4, 2026-12-07 | MIT | 7 KB | **Adopt**; cantoo already uses it |
| [marked](https://www.npmjs.com/package/marked) | 18.4.4, 2026-12-22 | MIT | 23 KB | **Adopt**; no runtime dependencies |
| [DOMPurify](https://www.npmjs.com/package/dompurify) | 3.5.2, 2026-12-20 | MPL-2.0 **or** Apache-2.0 | 14 KB | **Adopt** under Apache-2.0 |
| [PptxGenJS](https://www.npmjs.com/package/pptxgenjs) | 4.0.1, 2025-06-26 | MIT | 131 KB | **Adopt**, lazy-loaded |
| [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro) | Google Fonts main | OFL-1.1 | 133 KB TTF | **Adopt**; ship `OFL.txt` |

### What AGPL means here

- **Section 13** ([text](https://github.com/spdx/license-list-data/blob/main/text/AGPL-3.0-only.txt)) says that *if you modify the Program*, users interacting with it over a network must be offered the Corresponding Source [D].
- **PyMuPDF** is imported into our process. The cautious reading is that our backend and PyMuPDF form one combined work, so the backend must be offered under AGPL-compatible terms with full source. Distributing a Docker image also triggers the ordinary copyleft terms [A].
- **Ghostscript** run unmodified as a separate process has a reasonable argument that section 13 is not triggered [A]. Artifex publicly disagrees for hosted use: its [FAQ](https://ghostscript.com/faq/) says deploying in a SaaS environment requires a commercial licence [D]. For a free service this is an avoidable dispute.
- **pdf2docx** is now MIT, but it cannot run without PyMuPDF. The MIT label does not remove the AGPL obligation.
- **A public repository is not enough.** This repository is under the MIT licence, which does not meet AGPL terms.

If the owner later chooses AGPL-3.0 for the project, Ghostscript becomes an option for grayscale and hard PDF/A cases. PyMuPDF would still fail the no-AI rule.
