# Feature matrix

Tracks the 85 approved capabilities. `Tool` is the route that owns the capability (see `DESIGN_SYSTEM.md`).

Totals: Verified 51, Implemented 34.

Statuses: **Pending**, **In progress**, **Partially supported** (works with a stated gap), **Implemented** (works, evidence incomplete), **Verified** (output checked with a reader independent of the library that wrote it: qpdf and poppler for PDF, veraPDF for PDF/A, LibreOffice for slides), **Blocked**.

| ID | Capability | Runs | Tool | Status | Test coverage | Constraints and limitations |
|---|---|---|---|---|---|---|
| 01 | Merge PDF | Local | `merge` | Verified | operation tests, E2E `merge` | Drops outlines, forms and attachments |
| 02 | Advanced Split PDF | Local | `split` | Verified | operation tests, E2E `split` |  |
| 03 | Organize PDF | Local | `organize` | Verified | operation tests, E2E `organize` | Drops outlines, forms and attachments |
| 04 | Extract Pages | Local | `extract-pages` | Verified | operation tests, E2E `extract-pages` |  |
| 05 | Remove Pages | Local | `remove-pages` | Verified | operation tests, E2E `remove-pages` | Content of removed pages is absent from the output |
| 06 | Rotate PDF | Local | `rotate` | Verified | operation tests, E2E `rotate` | Steps of 90 degrees |
| 07 | Remove Blank Pages | Local | `remove-pages` | Verified | operation tests, E2E `remove-pages` | Suggests blank pages, the user confirms |
| 08 | Insert Blank Pages | Local | `organize` | Verified | operation tests, E2E `organize` |  |
| 09 | Reverse PDF | Local | `organize` | Verified | operation tests, E2E `organize` |  |
| 10 | Alternate and Mix PDF | Local | `merge` | Verified | operation tests, E2E `merge` |  |
| 11 | Compress PDF | Hybrid | `compress` | Verified | operation tests, E2E `compress`, server E2E `tools` | Text stays sharp; a file that is mostly text gets only a little smaller |
| 12 | Repair PDF | Server | `repair` | Verified | backend tests, server E2E `tools` | Parts damaged beyond reading are lost |
| 13 | Optimize PDF | Server | `compress` | Verified | backend tests, server E2E `tools` |  |
| 14 | Grayscale PDF | Local | `page-colors` | Verified | operation tests, E2E `page-colors` |  |
| 15 | Deskew PDF | Server | `deskew` | Verified | backend tests, server E2E `tools` | Up to 10 degrees, needs lines of text; turned corners are cut off |
| 16 | Linearize PDF | Server | `compress` | Verified | backend tests, server E2E `tools` | Compression and web order need two uploads |
| 17 | Remove Metadata | Local | `metadata` | Implemented | operation tests, E2E `metadata` | Authors of comments stay |
| 18 | Images to PDF | Local | `images-to-pdf` | Verified | operation tests, E2E `images-to-pdf` | JPG, PNG, WebP, BMP; one A4 page per image |
| 19 | Word to PDF | Server | `word-to-pdf` | Verified | backend tests, server E2E `tools` | Layout and fonts can differ; macros and embedded objects are refused |
| 20 | Excel to PDF | Server | `excel-to-pdf` | Verified | backend tests, server E2E `tools` | As 19; wide sheets span several pages unless fitted |
| 21 | PowerPoint to PDF | Server | `powerpoint-to-pdf` | Verified | backend tests, server E2E `tools` | As 19; no animation, sound or video |
| 22 | TXT to PDF | Local | `text-to-pdf` | Verified | operation tests, E2E `text-to-pdf` |  |
| 23 | Markdown to PDF | Local | `text-to-pdf` | Verified | operation tests, E2E `text-to-pdf` | Images are left out |
| 24 | HTML to PDF | Local | `html-to-pdf` | Implemented | operation tests, E2E `html-to-pdf` | Uses the print dialog of the browser, which automated tests cannot complete; no scripts, nothing loaded from the network |
| 25 | SVG to PDF | Local | `images-to-pdf` | Verified | operation tests, E2E `images-to-pdf` | Scripts and linked files are left out |
| 26 | Scan to PDF | Local | `scan-to-pdf` | Verified | component tests, E2E `scan-to-pdf` with a simulated camera | No perspective correction, crop or filters; a real camera is not tested |
| 27 | PDF to JPG | Local | `pdf-to-images` | Implemented | operation tests, E2E `pdf-to-images` |  |
| 28 | PDF to PNG | Local | `pdf-to-images` | Implemented | operation tests, E2E `pdf-to-images` |  |
| 29 | PDF to WebP | Local | `pdf-to-images` | Implemented | operation tests in browsers | Not in browsers that cannot write WebP, which the screen states |
| 30 | PDF to Word | Server | `pdf-to-word` | Implemented | backend tests, server E2E `tools` | Editable approximation; needs selectable text; not opened in Word |
| 31 | PDF to Excel | Server | `pdf-to-excel` | Implemented | backend tests, server E2E `tools` | Only tables with drawn lines; not opened in Excel |
| 32 | PDF to PowerPoint | Local | `pdf-to-powerpoint` | Verified | operation tests, E2E `pdf-to-powerpoint`, opened in LibreOffice | Slides are pictures; not opened in PowerPoint |
| 33 | PDF to TXT | Local | `pdf-to-text` | Implemented | operation tests, E2E `pdf-to-text` | No text from scans |
| 34 | PDF to PDF/A | Server | `pdf-to-pdfa` | Verified | backend tests, server E2E `tools`, veraPDF checks every result | Passwords are removed; pages can become pictures if a font is missing |
| 35 | Extract Images | Local | `pdf-to-images` | Implemented | operation tests, E2E `pdf-to-images` | Drawings made of lines are not images |
| 36 | PDF to HTML | Server | `pdf-to-html` | Implemented | backend tests, server E2E `tools` | Fixed page size; drawings are lost |
| 37 | Edit PDF | Local | `edit` | Verified | operation tests, E2E `edit`, screen compared with poppler | Adds text, pictures and shapes; replaces one line at a time by covering it, so the old text stays in the file, which the screen says; the typeface can differ |
| 38 | Annotate PDF | Local | `annotate` | Verified | operation tests, E2E `annotate`, screen compared with poppler | Existing shapes, stamps and text boxes can be removed but not redrawn |
| 39 | Watermark PDF | Local | `watermark` | Verified | operation tests, E2E `watermark` |  |
| 40 | Advanced Page Numbers | Local | `page-numbers` | Verified | operation tests, E2E `page-numbers` |  |
| 41 | Crop PDF | Local | `crop` | Verified | crop math tests, E2E `crop` | Hides content, does not remove it |
| 42 | Resize PDF | Local | `page-size` | Verified | operation tests, E2E `page-size` | Content outside the new paper is hidden and reported |
| 43 | Header and Footer | Local | `page-numbers` | Verified | operation tests, E2E `page-numbers` |  |
| 44 | Add Margins | Local | `page-size` | Verified | operation tests, E2E `page-size` |  |
| 45 | Add Background | Local | `watermark` | Verified | operation tests, E2E `watermark` |  |
| 46 | Add Hyperlinks | Local | `edit` | Verified | operation tests, E2E `edit` | Web, e-mail and page links |
| 47 | Edit Metadata | Local | `metadata` | Implemented | operation tests, E2E `metadata` |  |
| 48 | Bookmarks | Local | `bookmarks` | Verified | operation tests, E2E `bookmarks` | Commands in existing bookmarks are removed |
| 49 | Protect PDF | Local | `protect` | Verified | operation tests, E2E `protect` |  |
| 50 | Unlock PDF | Local | `unlock` | Verified | operation tests, E2E `unlock` | Needs the password |
| 51 | Change Password | Local | `protect` | Verified | operation tests, E2E `protect` |  |
| 52 | PDF Permissions | Local | `protect` | Verified | operation tests, E2E `protect` | Some apps ignore permissions |
| 53 | Redact PDF | Local | `redact` | Verified | operation tests, E2E `redact`, search of all decoded objects and fonts; coordinator repeated the reviewed leak | Pages with marked areas become images; fonts of kept pages are rewritten; attachments are dropped; the size of a black box shows the length of the text. Not tested in Acrobat |
| 54 | Sanitize PDF | Server | `sanitize` | Verified | backend tests, server E2E `tools`; coordinator repeated ten samples of the review | Does not replace redaction; comments and visible form text stay; letters of a removed layer can stay in a shared font |
| 55 | Sign PDF | Local | `sign` | Verified | operation tests, E2E `sign` | A picture, not a digital signature |
| 56 | Fill PDF Forms | Local | `fill-form` | Verified | operation tests, E2E `fill-form` | XFA-only forms are refused; field scripts do not run |
| 57 | Create PDF Forms | Local | `create-form` | Implemented | operation tests, E2E `create-form` | No text size setting; starting values only for text fields |
| 58 | Flatten PDF | Local | `flatten` | Verified | operation tests, E2E `flatten` | Notes without a stored drawing stay |
| 59 | Reset PDF Forms | Local | `fill-form` | Implemented | operation tests, E2E `fill-form` |  |
| 60 | Export Form Data | Local | `fill-form` | Implemented | operation tests, E2E `fill-form` | CSV, JSON, XFDF; no FDF |
| 61 | Import Form Data | Local | `fill-form` | Implemented | operation tests, E2E `fill-form` | CSV, JSON, XFDF; no FDF |
| 62 | PDF Viewer | Local | `viewer` | Implemented | unit tests, E2E `viewer` | Real print dialogs are not tested |
| 63 | Compare PDF | Local | `compare` | Implemented | operation tests, E2E `compare` | Compares page images and text |
| 64 | PDF Information | Local | `metadata` | Implemented | operation tests, E2E `metadata` |  |
| 65 | N-up PDF | Local | `page-layout` | Verified | operation tests, E2E `page-layout` | Form fields become page content; links are removed |
| 66 | Booklet PDF | Local | `page-layout` | Verified | operation tests, E2E `page-layout` | As 65 |
| 67 | Split in Half | Local | `page-layout` | Verified | operation tests, E2E `page-layout` | The other half is hidden, not deleted |
| 68 | Invert Colors | Local | `page-colors` | Verified | operation tests, E2E `page-colors` |  |
| 69 | Extract Attachments | Local | `attachments` | Implemented | operation tests, E2E `attachments` |  |
| 70 | Add Attachments | Local | `attachments` | Verified | operation tests, E2E `attachments` |  |
| 71 | Batch Processing | App | system | Implemented | unit tests, E2E `batch`, server E2E `batch` | Tools that need work on single pages take one file; memory on real phones is not tested |
| 72 | Workflow Builder | App | system | Implemented | unit tests, E2E `workflows` | Saved in the browser only; passwords are asked at each run |
| 73 | Local-only Mode | App | system | Implemented | E2E `platform`, server E2E `jobs` | Enforced by the content security policy of the browser |
| 74 | PWA and Offline Mode | App | system | Implemented | unit tests, E2E `offline` | Installation on a real device is not tested |
| 75 | Drag and Drop | App | system | Implemented | FileDropzone tests, E2E `intake` |  |
| 76 | Clipboard Support | App | system | Implemented | E2E `intake` | Pastes files; browsers do not offer every type |
| 77 | Undo and Redo | App | system | Implemented | unit tests, E2E `organize`, `bookmarks`, `redact` | Within one tool |
| 78 | Live Preview | App | system | Implemented | unit tests, screenshots | Not for conversions on the server |
| 79 | Favorites | App | system | Implemented | E2E `shell` |  |
| 80 | Recent Tools | App | system | Implemented | E2E `shell` |  |
| 81 | Dark Mode | App | system | Implemented | E2E `shell`, `accessibility` |  |
| 82 | Vietnamese and English localization | App | system | Implemented | catalog tests, E2E `platform`, `responsive` |  |
| 83 | Download as ZIP | App | system | Implemented | E2E `batch`, `pdf-to-images`, `split` |  |
| 84 | Processing Progress and Cancellation | App | system | Implemented | runner tests, server E2E `jobs` |  |
| 85 | Automatic Server Cleanup | Server | system | Implemented | backend tests, server E2E `jobs` | At most 10 minutes; not run on Render |
