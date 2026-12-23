# Feature matrix

Tracks the 85 approved capabilities. `Tool` is the route that owns the capability (see `DESIGN_SYSTEM.md`).

Totals: Implemented 4, Partially supported 7, Pending 74. None is verified yet.

Statuses: **Pending**, **In progress**, **Partially supported** (works with a stated gap), **Implemented** (works, evidence incomplete), **Verified** (output checked with an independent reader), **Blocked**.

| ID | Capability | Runs | Tool | Status | Test coverage | Constraints and limitations |
|---|---|---|---|---|---|---|
| 01 | Merge PDF | Local | `merge` | Implemented | merge engine and component tests, E2E | Drops outlines, forms and attachments |
| 02 | Advanced Split PDF | Local | `split` | Partially supported | split tests, E2E | One continuous range only |
| 03 | Organize PDF | Local | `organize` | Implemented | engine tests, E2E | Drops outlines, forms and attachments; removed pages can leak (D7) |
| 04 | Extract Pages | Local | `extract-pages` | Pending |  |  |
| 05 | Remove Pages | Local | `remove-pages` | Partially supported | through Organize | Removed pages can leak (D7) |
| 06 | Rotate PDF | Local | `rotate` | Partially supported | through Organize | +90 degrees per page only |
| 07 | Remove Blank Pages | Local | `remove-pages` | Pending |  |  |
| 08 | Insert Blank Pages | Local | `organize` | Pending |  |  |
| 09 | Reverse PDF | Local | `organize` | Pending |  |  |
| 10 | Alternate and Mix PDF | Local | `merge` | Pending |  |  |
| 11 | Compress PDF | Hybrid | `compress` | Pending |  |  |
| 12 | Repair PDF | Server | `repair` | Pending |  |  |
| 13 | Optimize PDF | Server | `compress` | Pending |  |  |
| 14 | Grayscale PDF | Hybrid | `page-colors` | Pending |  |  |
| 15 | Deskew PDF | Server | `deskew` | Pending |  |  |
| 16 | Linearize PDF | Server | `compress` | Pending |  |  |
| 17 | Remove Metadata | Local | `metadata` | Pending |  |  |
| 18 | Images to PDF | Local | `images-to-pdf` | Partially supported | engine tests, E2E | JPG and PNG only |
| 19 | Word to PDF | Server | `word-to-pdf` | Pending |  |  |
| 20 | Excel to PDF | Server | `excel-to-pdf` | Pending |  |  |
| 21 | PowerPoint to PDF | Server | `powerpoint-to-pdf` | Pending |  |  |
| 22 | TXT to PDF | Local | `text-to-pdf` | Pending |  |  |
| 23 | Markdown to PDF | Local | `text-to-pdf` | Pending |  |  |
| 24 | HTML to PDF | Hybrid | `html-to-pdf` | Pending |  |  |
| 25 | SVG to PDF | Local | `images-to-pdf` | Pending |  |  |
| 26 | Scan to PDF | Local | `scan-to-pdf` | Partially supported | component tests, E2E | No perspective correction, crop or filters |
| 27 | PDF to JPG | Local | `pdf-to-images` | Pending |  |  |
| 28 | PDF to PNG | Local | `pdf-to-images` | Pending |  |  |
| 29 | PDF to WebP | Local | `pdf-to-images` | Pending |  |  |
| 30 | PDF to Word | Server | `pdf-to-word` | Pending |  |  |
| 31 | PDF to Excel | Server | `pdf-to-excel` | Pending |  |  |
| 32 | PDF to PowerPoint | Local | `pdf-to-powerpoint` | Pending |  |  |
| 33 | PDF to TXT | Local | `pdf-to-text` | Pending |  |  |
| 34 | PDF to PDF/A | Server | `pdf-to-pdfa` | Pending |  |  |
| 35 | Extract Images | Hybrid | `pdf-to-images` | Pending |  |  |
| 36 | PDF to HTML | Server | `pdf-to-html` | Pending |  |  |
| 37 | Edit PDF | Local | `edit` | Pending |  |  |
| 38 | Annotate PDF | Local | `annotate` | Pending |  |  |
| 39 | Watermark PDF | Local | `watermark` | Pending |  |  |
| 40 | Advanced Page Numbers | Local | `page-numbers` | Partially supported | engine tests, E2E | Digits only, no formats |
| 41 | Crop PDF | Local | `crop` | Implemented | crop math tests, E2E | Hides content, does not remove it |
| 42 | Resize PDF | Local | `page-size` | Pending |  |  |
| 43 | Header and Footer | Local | `page-numbers` | Pending |  |  |
| 44 | Add Margins | Local | `page-size` | Pending |  |  |
| 45 | Add Background | Local | `watermark` | Pending |  |  |
| 46 | Add Hyperlinks | Local | `edit` | Pending |  |  |
| 47 | Edit Metadata | Local | `metadata` | Pending |  |  |
| 48 | Bookmarks | Local | `bookmarks` | Pending |  |  |
| 49 | Protect PDF | Hybrid | `protect` | Pending |  |  |
| 50 | Unlock PDF | Hybrid | `unlock` | Pending |  |  |
| 51 | Change Password | Hybrid | `protect` | Pending |  |  |
| 52 | PDF Permissions | Server | `protect` | Pending |  |  |
| 53 | Redact PDF | Server | `redact` | Pending |  |  |
| 54 | Sanitize PDF | Server | `sanitize` | Pending |  |  |
| 55 | Sign PDF | Local | `sign` | Pending |  |  |
| 56 | Fill PDF Forms | Local | `fill-form` | Pending |  |  |
| 57 | Create PDF Forms | Local | `create-form` | Pending |  |  |
| 58 | Flatten PDF | Local | `flatten` | Pending |  |  |
| 59 | Reset PDF Forms | Local | `fill-form` | Pending |  |  |
| 60 | Export Form Data | Local | `fill-form` | Pending |  |  |
| 61 | Import Form Data | Local | `fill-form` | Pending |  |  |
| 62 | PDF Viewer | Local | `viewer` | Pending |  |  |
| 63 | Compare PDF | Hybrid | `compare` | Pending |  |  |
| 64 | PDF Information | Local | `metadata` | Pending |  |  |
| 65 | N-up PDF | Local | `page-layout` | Pending |  |  |
| 66 | Booklet PDF | Local | `page-layout` | Pending |  |  |
| 67 | Split in Half | Local | `page-layout` | Pending |  |  |
| 68 | Invert Colors | Local | `page-colors` | Pending |  |  |
| 69 | Extract Attachments | Local | `attachments` | Pending |  |  |
| 70 | Add Attachments | Local | `attachments` | Pending |  |  |
| 71 | Batch Processing | App | system | Pending |  |  |
| 72 | Workflow Builder | App | system | Pending |  |  |
| 73 | Local-only Mode | App | system | Pending |  |  |
| 74 | PWA and Offline Mode | App | system | Pending |  |  |
| 75 | Drag and Drop | App | system | Partially supported | FileDropzone tests | Only on the drop area |
| 76 | Clipboard Support | App | system | Pending |  |  |
| 77 | Undo and Redo | App | system | Pending |  |  |
| 78 | Live Preview | App | system | Pending |  |  |
| 79 | Favorites | App | system | Pending |  |  |
| 80 | Recent Tools | App | system | Pending |  |  |
| 81 | Dark Mode | App | system | Pending |  |  |
| 82 | Vietnamese and English localization | App | system | Pending |  |  |
| 83 | Download as ZIP | App | system | Pending |  |  |
| 84 | Processing Progress and Cancellation | App | system | Implemented | worker client tests | Percentage reaches 100 before saving ends |
| 85 | Automatic Server Cleanup | Server | system | Pending |  |  |
