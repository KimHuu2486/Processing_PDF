# Design system

Scope: information architecture, tokens, layouts, components and copy for the 85 capabilities.
Evidence labels: **M** measured in this workspace, **D** documented (URL given), **A** assumed or a design judgement.

## 0. Direction in brief

| Topic | Decision |
|---|---|
| Product | A tool drawer for people who need one PDF job done now, often on a phone, often in Vietnamese |
| Character | Exact, plain, unhurried |
| Visual idea | The page is the only rich object. The interface is neutral grey; colour on screen comes from the user's own pages |
| Colour rule | Red acts, blue marks. Brand red is the one primary action per screen. Blue is selection and focus. Nothing else is coloured except status |
| Shape | Rows and hairlines, not cards. Radii 4, 6 and 10 px. One shadow, only on overlays |
| Type | IBM Plex Sans, 400 and 600 (500 for tool names) |
| Structure | 44 tools, 8 categories, 4 screen templates |

Why blue is added: the current focus ring (`#e54b3f`) on the current primary button (`#cb352c`) has 1.32:1 contrast (**M**), and red selection next to a Delete action reads as "marked for deletion" (**A**).

### Current UI, observed

Chrome, preview build, two generated 8-page PDFs, at 360x740, 768x1024 and 1440x900. No horizontal overflow at any width (**M**).

| Finding | Evidence | Consequence |
|---|---|---|
| First tool starts at y=565 on a 360x740 screen | **M** `src/app/HomePage.tsx:8-22` badge, headline, paragraph | Replace the hero with title and search |
| 7 tools take 2,842 px at 360 | **M** `HomePage.tsx:47` `min-h-56` cards | Does not scale to 44; use rows |
| Primary action is at y=3,663 for an 8-page file in Organize, y=1,797 for two files in Merge (360 wide) | **M** `src/features/organize/OrganizeTool.tsx:252`, `src/features/merge/MergeTool.tsx:191` | Sticky action bar on every tool |
| Organize shows one page per row at 360 | **M** `src/components/SortableGrid.tsx:211` `grid-cols-1`; three 44 px buttons per item at `:68-95` | Selection plus one toolbar instead of buttons on every page |
| Privacy is repeated in the badge, intro, subtitle, 3-column block, footer, tool notice, dropzone and dialog | **M** `HomePage.tsx:9-20,32,68-87`, `src/app/AppShell.tsx:128`, `src/components/ToolLayout.tsx:86`, `src/components/FileDropzone.tsx:29`, `src/components/Warnings.tsx:41` | One statement in the footer and privacy page. Several become false once server tools exist |
| Technical words in the UI: "Crop không phải redaction", "CropBox", "GitHub Pages", "pt" | **M** `src/features/crop/CropTool.tsx:248,249,521,524`, `HomePage.tsx:84` | Rewrite, see section 5 |
| "file" and "tệp" are mixed | **M** `MergeTool.tsx:97` and `FileDropzone.tsx:30` | Use "tệp" |
| Crop handles announce `north-west` inside Vietnamese labels | **M** `CropTool.tsx:376` | Translate |
| The crop preview wrapper sets `touch-none` | **M** `CropTool.tsx:325` | A finger on the page cannot scroll; restrict it to the frame and handles |
| Safe-area padding is used but the viewport tag has no `viewport-fit=cover` | **M** `index.html:5`, `AppShell.tsx:45` | Insets stay 0 on notched phones (**A**, from the CSS env() definition; not tested on a device) |
| Inter is named but no font file is loaded | **M** `src/styles.css:20`, no `@font-face` in `src` | Text differs per machine |
| Two byte formatters, fixed decimal point | **M** `src/components/formatBytes.ts:13`, `src/features/shared/toolUtils.ts:32` | One `Intl.NumberFormat` helper |

Keep: react-aria-components, the dnd-kit keyboard support and Vietnamese announcements (`SortableGrid.tsx:184-210`), 44 px controls, cancel during processing, lazy page rendering, `#/slug` routes.

### What the reference sites do

Public pages viewed on desktop and mobile; no file was uploaded, so their steps after file selection were not observed.

| Pattern | smallpdf.com | ilovepdf.com | For this product |
|---|---|---|---|
| Tool index | Flat list of 50+ on `/pdf-tools` | Card grid with category filters | Grouped rows plus search |
| Tool page | Title and a large drop area first | Title and one large button first | Same order: name, then file |
| One URL per job | Yes, including separate delete, extract, rotate | Yes, same | Yes; people search by job, not by engine |
| Modes | JPG and PNG separate | PDF to JPG also extracts images | One tool with a format choice, plus search aliases |
| Header | Tools menu and six links | Three jobs and two menus | Wordmark, search, menu |
| Distinctive look | Solid coloured drop block, Source Sans 3 | Coloured tile icons, pill filters, red heart mark | Avoid all of these |

Sources (**D**): https://smallpdf.com/pdf-tools, https://smallpdf.com/merge-pdf, https://www.ilovepdf.com/, https://www.ilovepdf.com/merge_pdf

## 1. Information architecture

44 tools. A script confirmed every ID 01-70 is owned by exactly one tool, slugs are unique and all seven existing slugs are kept (**M**). 26 run in the browser only, 7 have a server option, 11 need the server.

Rules:

- Route stays `#/slug`. Modes use a query: `#/merge?mode=alternate`. `src/app/useHashRoute.ts:4` already drops the query for matching; tools need to read it.
- Slugs are English in both languages and never change. A renamed tool keeps its slug.
- Search folds case and diacritics (NFD, strip marks, `đ` to `d`), so folded aliases are listed for checking only and need not be stored.
- Rank: name prefix, then alias prefix, then word match, then description. For a shared word such as `docx`, list both directions; "X sang PDF" comes first when the query is only a format name.
- Names in the table are the menu label, page title and document title.

**Sắp xếp trang / Organize pages** (`organize`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `merge` | Gộp PDF | Merge PDF | Ghép nhiều tệp PDF theo thứ tự bạn chọn / Combine PDF files in the order you choose | ghép pdf (ghep pdf); nối pdf (noi pdf); trộn trang xen kẽ (tron trang xen ke) | combine, join, alternate, mix | 01, 10 | Browser |
| `split` | Tách PDF | Split PDF | Chia một tệp thành nhiều tệp nhỏ hơn / Divide one file into several smaller files | chia pdf; cắt pdf (cat pdf); tách trang chẵn lẻ (tach trang chan le) | separate, divide, page ranges, odd even | 02 | Browser |
| `organize` | Sắp xếp trang | Organize pages | Đổi thứ tự, xoay, xóa hoặc chèn trang / Reorder, rotate, delete or insert pages | đổi thứ tự trang (doi thu tu trang); chèn trang trắng (chen trang trang); đảo ngược trang (dao nguoc trang) | reorder, rearrange, insert blank, reverse | 03, 08, 09 | Browser |
| `extract-pages` | Trích trang | Extract pages | Lưu các trang đã chọn thành tệp mới / Save selected pages as a new file | lấy trang (lay trang); lưu một trang (luu mot trang); tách lấy trang (tach lay trang) | pull pages, save pages, select pages | 04 | Browser |
| `remove-pages` | Xóa trang | Remove pages | Bỏ các trang không cần, kể cả trang trắng / Delete unwanted pages, including blank ones | bỏ trang (bo trang); xóa trang trắng (xoa trang trang); loại trang (loai trang) | delete pages, remove blank pages | 05, 07 | Browser |
| `rotate` | Xoay trang | Rotate pages | Xoay một, nhiều hoặc tất cả trang / Turn one, several or all pages | quay trang; lật trang ngang dọc (lat trang ngang doc) | turn, orientation, landscape, portrait | 06 | Browser |

**Tối ưu và sửa / Optimize and fix** (`optimize`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `compress` | Giảm dung lượng | Compress PDF | Làm tệp nhẹ hơn để gửi hoặc lưu / Make a file smaller to send or store | nén pdf (nen pdf); giảm mb (giam mb); tối ưu xem web (toi uu xem web) | reduce size, shrink, optimize, fast web view | 11, 13, 16 | Browser, server option |
| `repair` | Sửa tệp lỗi | Repair PDF | Khôi phục tệp PDF hỏng hoặc không mở được / Recover a damaged PDF that will not open | phục hồi pdf (phuc hoi pdf); pdf bị hỏng (pdf bi hong); không mở được (khong mo duoc) | fix, recover, corrupt, damaged | 12 | Server |
| `deskew` | Chỉnh thẳng trang | Deskew pages | Làm thẳng các trang quét bị nghiêng / Straighten tilted scanned pages | trang bị nghiêng (trang bi nghieng); làm thẳng bản quét (lam thang ban quet) | straighten, tilted scan | 15 | Server |
| `page-colors` | Đổi màu trang | Page colors | Chuyển trang sang thang xám hoặc đảo màu / Turn pages to grayscale or invert colors | trắng đen (trang den); thang xám (thang xam); đảo màu (dao mau); âm bản (am ban) | grayscale, black and white, invert, negative | 14, 68 | Browser, server option |

**Chuyển sang PDF / Convert to PDF** (`to-pdf`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `images-to-pdf` | Ảnh sang PDF | Images to PDF | Ghép ảnh JPG, PNG, WebP, BMP hoặc SVG thành PDF / Combine JPG, PNG, WebP, BMP or SVG images | jpg sang pdf; png sang pdf; hình ảnh sang pdf (hinh anh sang pdf) | jpg to pdf, png, webp, bmp, svg, photo | 18, 25 | Browser |
| `scan-to-pdf` | Quét sang PDF | Scan to PDF | Chụp giấy tờ bằng camera và lưu thành PDF / Capture paper documents with your camera | chụp tài liệu (chup tai lieu); máy quét (may quet); scan | camera, scanner, document photo | 26 | Browser |
| `word-to-pdf` | Word sang PDF | Word to PDF | Chuyển tệp DOCX thành PDF / Convert DOCX files to PDF | docx sang pdf; văn bản word (van ban word) | docx | 19 | Server |
| `excel-to-pdf` | Excel sang PDF | Excel to PDF | Chuyển bảng tính XLSX thành PDF / Convert XLSX spreadsheets to PDF | bảng tính sang pdf (bang tinh sang pdf); xlsx sang pdf | xlsx, spreadsheet | 20 | Server |
| `powerpoint-to-pdf` | PowerPoint sang PDF | PowerPoint to PDF | Chuyển bản trình chiếu PPTX thành PDF / Convert PPTX presentations to PDF | trình chiếu sang pdf (trinh chieu sang pdf); slide sang pdf | pptx, slides, presentation | 21 | Server |
| `text-to-pdf` | Văn bản sang PDF | Text to PDF | Chuyển tệp TXT hoặc Markdown thành PDF / Convert TXT or Markdown files to PDF | txt sang pdf; markdown sang pdf; dán chữ (dan chu) | txt, md, markdown, plain text | 22, 23 | Browser |
| `html-to-pdf` | HTML sang PDF | HTML to PDF | Chuyển tệp HTML thành PDF / Convert an HTML file to PDF | trang web sang pdf; tệp html (tep html) | web page, htm | 24 | Browser, server option |

**Chuyển từ PDF / Convert from PDF** (`from-pdf`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `pdf-to-images` | PDF sang ảnh | PDF to images | Lưu từng trang hoặc lấy các ảnh có trong tệp / Save each page, or the pictures inside the file | pdf sang jpg; pdf sang png; trích ảnh (trich anh) | pdf to jpg, png, webp, extract images | 27, 28, 29, 35 | Browser, server option |
| `pdf-to-word` | PDF sang Word | PDF to Word | Chuyển thành DOCX để sửa nội dung / Convert to DOCX so you can edit the content | pdf sang docx; chuyển word (chuyen word) | docx, doc, editable | 30 | Server |
| `pdf-to-excel` | PDF sang Excel | PDF to Excel | Lấy bảng trong PDF ra tệp XLSX / Pull tables from a PDF into XLSX | trích bảng (trich bang); pdf sang xlsx | xlsx, tables, spreadsheet | 31 | Server |
| `pdf-to-powerpoint` | PDF sang PowerPoint | PDF to PowerPoint | Đặt mỗi trang thành ảnh trên một slide / Place each page as an image on its own slide | pdf sang pptx; pdf sang slide | pptx, slides, presentation | 32 | Browser |
| `pdf-to-text` | PDF sang văn bản | PDF to text | Lấy phần chữ trong PDF ra tệp TXT / Save the text in a PDF as a TXT file | trích chữ (trich chu); lấy chữ (lay chu); sao chép văn bản (sao chep van ban) | txt, extract text, copy text | 33 | Browser |
| `pdf-to-html` | PDF sang HTML | PDF to HTML | Chuyển thành tệp mở được bằng trình duyệt / Convert to a file that opens in a browser | pdf sang trang web | web page, htm | 36 | Server |
| `pdf-to-pdfa` | PDF sang PDF/A | PDF to PDF/A | Tạo bản lưu trữ lâu dài theo chuẩn PDF/A / Create a long-term archive copy | lưu trữ lâu dài (luu tru lau dai); chuẩn pdfa (chuan pdfa) | pdfa, archive, iso 19005 | 34 | Server |

**Chỉnh sửa / Edit** (`edit`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `edit` | Sửa PDF | Edit PDF | Thêm chữ, ảnh, hình và liên kết vào trang / Add text, images, shapes and links to pages | chèn chữ (chen chu); chèn ảnh (chen anh); viết lên pdf (viet len pdf); liên kết (lien ket) | add text, add image, hyperlink, link | 37, 46 | Browser |
| `annotate` | Ghi chú PDF | Annotate PDF | Tô sáng, gạch chân, vẽ và thêm ghi chú / Highlight, underline, draw and add notes | tô sáng (to sang); đánh dấu (danh dau); bình luận (binh luan); vẽ (ve) | highlight, comment, underline, draw | 38 | Browser |
| `watermark` | Hình mờ và nền | Watermark and background | Đặt chữ, logo hoặc màu nền lên trang / Put text, a logo or a color behind or over pages | đóng dấu (dong dau); chèn logo (chen logo); watermark; màu nền (mau nen) | stamp, logo, background color | 39, 45 | Browser |
| `page-numbers` | Số trang và đầu, chân trang | Page numbers, header and footer | Thêm số trang, ngày hoặc chữ ở mép trang / Add page numbers, dates or text at page edges | đánh số trang (danh so trang); header; footer; tiêu đề trang (tieu de trang) | numbering, header, footer | 40, 43 | Browser |
| `crop` | Cắt lề PDF | Crop PDF | Chọn vùng hiển thị của một hoặc nhiều trang / Choose the visible area of one or more pages | cắt viền (cat vien); xén trang (xen trang); bỏ lề (bo le) | trim, cut margins | 41 | Browser |
| `page-size` | Khổ giấy và lề | Page size and margins | Đổi sang A4, Letter hoặc thêm lề trống / Change to A4 or Letter, or add margins | đổi khổ giấy (doi kho giay); a4; thêm lề (them le); phóng to thu nhỏ (phong to thu nho) | resize, a4, letter, scale, margins | 42, 44 | Browser |
| `metadata` | Thông tin tài liệu | Document details | Xem, sửa hoặc xóa tiêu đề, tác giả, từ khóa / View, edit or remove title, author and keywords | siêu dữ liệu (sieu du lieu); tác giả (tac gia); tiêu đề (tieu de); xóa thông tin (xoa thong tin) | metadata, properties, author, title, info | 17, 47, 64 | Browser |
| `bookmarks` | Mục lục PDF | Bookmarks | Thêm, đổi tên và sắp xếp các mục dấu trang / Add, rename and arrange bookmarks | dấu trang (dau trang); bookmark; đánh dấu chương (danh dau chuong) | outline, table of contents, chapters | 48 | Browser |

**Bảo mật / Security** (`security`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `protect` | Đặt mật khẩu | Protect PDF | Đặt, đổi mật khẩu và giới hạn quyền sử dụng / Set or change a password and limit permissions | khóa pdf (khoa pdf); đổi mật khẩu (doi mat khau); chặn in (chan in); chặn sao chép (chan sao chep) | password, encrypt, lock, permissions | 49, 51, 52 | Browser, server option |
| `unlock` | Gỡ mật khẩu | Unlock PDF | Bỏ mật khẩu khỏi tệp bạn mở được / Remove the password from a file you can open | mở khóa pdf (mo khoa pdf); xóa mật khẩu (xoa mat khau) | remove password, decrypt | 50 | Browser, server option |
| `redact` | Che và xóa nội dung | Redact PDF | Xóa hẳn chữ và ảnh nhạy cảm khỏi trang / Permanently remove sensitive text and images | bôi đen (boi den); ẩn thông tin (an thong tin); xóa thông tin nhạy cảm (xoa thong tin nhay cam) | black out, censor, hide text | 53 | Server |
| `sanitize` | Làm sạch tệp | Sanitize PDF | Xóa mã nhúng, tệp đính kèm và dữ liệu ẩn / Remove scripts, attachments and hidden data | xóa dữ liệu ẩn (xoa du lieu an); xóa javascript (xoa javascript) | clean, hidden data, javascript | 54 | Server |

**Ký và biểu mẫu / Sign and forms** (`forms`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `sign` | Ký PDF | Sign PDF | Vẽ, gõ hoặc tải lên hình chữ ký / Draw, type or add an image of your signature | chữ ký (chu ky); ký tên (ky ten); ký tài liệu (ky tai lieu) | signature, esign, initials | 55 | Browser |
| `fill-form` | Điền biểu mẫu | Fill form | Điền, đặt lại, nhập hoặc xuất dữ liệu biểu mẫu / Fill, reset, import or export form data | điền đơn (dien don); điền form (dien form); xuất csv (xuat csv); nhập dữ liệu (nhap du lieu) | form filler, reset, csv, json | 56, 59, 60, 61 | Browser |
| `create-form` | Tạo biểu mẫu | Create form | Thêm ô nhập, ô chọn và danh sách vào PDF / Add text boxes, checkboxes and lists to a PDF | thiết kế biểu mẫu (thiet ke bieu mau); thêm ô điền (them o dien) | form builder, fields, checkbox | 57 | Browser |
| `flatten` | Cố định nội dung | Flatten PDF | Biến ô điền và ghi chú thành nội dung trang / Turn form fields and notes into page content | làm phẳng (lam phang); khóa biểu mẫu (khoa bieu mau); không cho sửa ô (khong cho sua o) | flatten form, make non-editable | 58 | Browser |

**Xem và tiện ích / View and utilities** (`utilities`)

| Slug | vi | en | Description vi / en | Aliases vi (folded form) | Aliases en | IDs | Runs |
|---|---|---|---|---|---|---|---|
| `viewer` | Xem PDF | View PDF | Mở, tìm chữ, phóng to và in tài liệu / Open, search, zoom and print a document | đọc pdf (doc pdf); mở pdf (mo pdf); in pdf | reader, open, print, search | 62 | Browser |
| `compare` | So sánh PDF | Compare PDFs | Tìm điểm khác nhau giữa hai tệp / Find the differences between two files | đối chiếu (doi chieu); khác nhau (khac nhau); hai phiên bản (hai phien ban) | diff, changes, versions | 63 | Browser, server option |
| `page-layout` | Bố cục in | Print layout | Nhiều trang một tờ, in sổ gấp hoặc cắt đôi trang / Several pages per sheet, booklets, split pages | 2 trang 1 tờ (2 trang 1 to); in sách (in sach); cắt đôi trang (cat doi trang) | n-up, 2 up, booklet, imposition, split in half | 65, 66, 67 | Browser |
| `attachments` | Tệp đính kèm | Attachments | Thêm hoặc lấy tệp đính kèm trong PDF / Add or save files attached to a PDF | đính kèm tệp (dinh kem tep); trích tệp đính kèm (trich tep dinh kem) | attach file, embedded files | 69, 70 | Browser |

### Capability map 01-70

Parameters open the tool in the right state from search, workflows and links.

| ID | Opens | Where in the tool | ID | Opens | Where in the tool |
|---|---|---|---|---|---|
| 01 | `merge` | List of files with order | 36 | `pdf-to-html` | Upload consent |
| 02 | `split` | Method: ranges, single pages, every N, odd, even | 37 | `edit` | Editor |
| 03 | `organize` | Page grid | 38 | `annotate` | Editor with markup tools |
| 04 | `extract-pages` | Page grid, select to keep | 39 | `watermark` | Settings with live preview |
| 05 | `remove-pages` | Page grid, select to remove | 40 | `page-numbers` | Position, format, start number |
| 06 | `rotate` | Page grid, select then rotate | 41 | `crop` | Editor with one crop frame |
| 07 | `remove-pages` `?mode=blank` | “Tìm trang trắng” preselects candidates; user corrects the selection | 42 | `page-size` | Paper choice |
| 08 | `organize` `?action=insert` | “Chèn” in the selection bar | 43 | `page-numbers` `?mode=header-footer` | Tab “Đầu và chân trang” |
| 09 | `organize` `?action=reverse` | “Đảo ngược” in the more menu | 44 | `page-size` `?mode=margins` | Tab “Lề” |
| 10 | `merge` `?mode=alternate` | Setting “Cách ghép: xen kẽ trang” | 45 | `watermark` `?mode=background` | Tab “Nền” |
| 11 | `compress` | Level: 3 named choices | 46 | `edit` `?tool=link` | Editor tool “Liên kết” |
| 12 | `repair` | One action, result lists what changed | 47 | `metadata` | Form |
| 13 | `compress` `?mode=lossless` | Choice “Giữ nguyên chất lượng” | 48 | `bookmarks` | Tree list with page preview |
| 14 | `page-colors` `?mode=grayscale` | Choice “Thang xám” | 49 | `protect` | Password form |
| 15 | `deskew` | Before/after preview | 50 | `unlock` | Current password, then save |
| 16 | `compress` `?web=1` | Checkbox “Mở nhanh khi xem trên web”, a job of its own on the server: it hides the level | 51 | `protect` `?mode=change` | Shown when the opened file already has a password |
| 17 | `metadata` `?action=clear` | Button “Xóa tất cả thông tin” | 52 | `protect` `?mode=permissions` | Disclosure “Giới hạn quyền”; upload consent |
| 18 | `images-to-pdf` | Accepts jpg, png, webp, bmp | 53 | `redact` | Editor with mark, review, apply steps |
| 19 | `word-to-pdf` | File, then convert | 54 | `sanitize` | Checklist of what will be removed |
| 20 | `excel-to-pdf` | File, page fit choice | 55 | `sign` | Editor with signature sheet |
| 21 | `powerpoint-to-pdf` | File, then convert | 56 | `fill-form` | Editor in fill mode |
| 22 | `text-to-pdf` | Accepts txt or pasted text | 57 | `create-form` | Editor with field tools |
| 23 | `text-to-pdf` `?format=md` | Detected from .md or chosen | 58 | `flatten` | Choice: fields, notes, both |
| 24 | `html-to-pdf` | Accepts html file; browser rendering first | 59 | `fill-form` `?action=reset` | More menu “Đặt lại biểu mẫu” |
| 25 | `images-to-pdf` | Accepts svg; same picker | 60 | `fill-form` `?action=export` | More menu “Xuất dữ liệu” JSON, CSV |
| 26 | `scan-to-pdf` | Camera, corners, filter, page list | 61 | `fill-form` `?action=import` | More menu “Nhập dữ liệu” |
| 27 | `pdf-to-images` `?format=jpg` | Format choice | 62 | `viewer` | Editor shell, read only |
| 28 | `pdf-to-images` `?format=png` | Format choice | 63 | `compare` | Two panes, change list |
| 29 | `pdf-to-images` `?format=webp` | Format choice | 64 | `metadata` | Read-only block above the form |
| 30 | `pdf-to-word` | Upload consent | 65 | `page-layout` `?mode=n-up` | Choice “Nhiều trang trên một tờ” |
| 31 | `pdf-to-excel` | Upload consent | 66 | `page-layout` `?mode=booklet` | Choice “Sổ gấp” |
| 32 | `pdf-to-powerpoint` | Notice: text on slides is not editable | 67 | `page-layout` `?mode=halves` | Choice “Cắt đôi trang” |
| 33 | `pdf-to-text` | Page range, copy or save | 68 | `page-colors` `?mode=invert` | Choice “Đảo màu” |
| 34 | `pdf-to-pdfa` | Reports pass or fail of validation | 69 | `attachments` | List with save buttons |
| 35 | `pdf-to-images` `?mode=embedded` | Choice “Ảnh có trong tệp” | 70 | `attachments` `?action=add` | Button “Thêm tệp đính kèm” |

Shortcuts that reach a capability from a second tool: Organize also deletes and rotates (05, 06), and the viewer links to Document details (64). These reuse the same commands and are not separate tools.

### Capabilities 71-85

| ID | Place in the UI |
|---|---|
| 71 Batch | Tools whose settings apply equally to every file accept several files. The file list becomes the batch list with a status per row. No separate page |
| 72 Workflow Builder | `#/workflows`, linked in the menu and at the end of the homepage list |
| 73 Local-only Mode | Menu > Tải tệp lên máy chủ, and a switch on the privacy page. Hides server-only tools and server options |
| 74 PWA/Offline | Browser install entry in Menu when available. A single line under the header when offline and a server tool is open |
| 75 Drag and Drop | Whole window is a drop target. On the homepage a drop opens "Chọn việc cần làm" with matching tools |
| 76 Clipboard | Paste works wherever files are accepted; paste text in `text-to-pdf`; copy in `pdf-to-text` and viewer |
| 77 Undo/Redo | Two buttons in the header of page-grid, editor and workflow screens; Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z |
| 78 Live Preview | Preview pane in tools whose settings change the page |
| 79 Favorites | Star in the tool header; "Đã ghim" group on top of the homepage, only when not empty |
| 80 Recent Tools | "Dùng gần đây" group, at most 4, only when not empty. Stores slugs, never file names |
| 81 Dark Mode | Menu > Cài đặt: Theo hệ thống, Sáng, Tối |
| 82 vi/en | Menu > Ngôn ngữ. Default vi. Also sets `lang` on the document |
| 83 ZIP | Primary download when a job returns more than one file; single files remain available |
| 84 Progress + Cancel | Action bar turns into progress with Hủy |
| 85 Server Cleanup | Stated in the consent text. The server deletes the result once the page has received it, and the done state says so |

### Navigation

- Header, 56 px: "PDF Tools" links home, "By KimHuu" beside it in plain text, then search (icon below 1024 px, except on the homepage where the field is in the page), then Menu.
- Menu: Tất cả công cụ, Quy trình, Cài đặt (theme, local-only), Ngôn ngữ, Quyền riêng tư. It does not list 44 tools.
- Footer on the homepage and simple tools: "PDF Tools By KimHuu", Quyền riêng tư, source link. No footer in page-grid and editor screens; there "By KimHuu" is in the menu.
- `/` or Ctrl/Cmd+K focuses search. `/` is ignored while typing in a field.

## 2. Tokens

This block was compiled with the repository's Tailwind 4 and rendered in Chrome in both themes (**M**).

```css
:root {
  color-scheme: light;
  --bg: #f6f6f7;
  --surface: #ffffff;
  --sunken: #ececee;
  --text: #1b1c1e;
  --text-2: #4c4f55;
  --text-3: #5f626a;
  --border: #dcdde0;
  --control: #7d8087;
  --brand: #cb352c;
  --brand-hover: #aa2923;
  --brand-active: #8d2723;
  --on-brand: #ffffff;
  --brand-text: #aa2923;
  --select: #1f5fbf;
  --on-select: #ffffff;
  --select-subtle: #e9f0fb;
  --focus: #1f5fbf;
  --danger: #a61b29;
  --danger-subtle: #fdf0f0;
  --success: #1a6e3e;
  --success-subtle: #edf7f0;
  --warning: #7a4a00;
  --warning-subtle: #fdf5e2;
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #141516;
  --surface: #1d1e20;
  --sunken: #0d0e0f;
  --text: #ededee;
  --text-2: #b6b8bd;
  --text-3: #9699a0;
  --border: #33353a;
  --control: #7b7f87;
  --brand: #cb352c;
  --brand-hover: #b92f27;
  --brand-active: #aa2923;
  --on-brand: #ffffff;
  --brand-text: #ff9a8c;
  --select: #8ab4f8;
  --on-select: #10233f;
  --select-subtle: #1f2c42;
  --focus: #8ab4f8;
  --danger: #ff9aa2;
  --danger-subtle: #35191c;
  --success: #7fd1a0;
  --success-subtle: #14291c;
  --warning: #f0c169;
  --warning-subtle: #2f2510;
}
@theme inline {
  --color-bg: var(--bg);
  --color-surface: var(--surface);
  --color-sunken: var(--sunken);
  --color-text: var(--text);
  --color-text-2: var(--text-2);
  --color-text-3: var(--text-3);
  --color-border: var(--border);
  --color-control: var(--control);
  --color-brand: var(--brand);
  --color-brand-hover: var(--brand-hover);
  --color-brand-active: var(--brand-active);
  --color-on-brand: var(--on-brand);
  --color-brand-text: var(--brand-text);
  --color-select: var(--select);
  --color-on-select: var(--on-select);
  --color-select-subtle: var(--select-subtle);
  --color-focus: var(--focus);
  --color-danger: var(--danger);
  --color-danger-subtle: var(--danger-subtle);
  --color-success: var(--success);
  --color-success-subtle: var(--success-subtle);
  --color-warning: var(--warning);
  --color-warning-subtle: var(--warning-subtle);
}
@theme {
  --font-sans: "IBM Plex Sans Variable", system-ui, "Segoe UI", sans-serif;
  --text-xs: 0.8125rem;   --text-xs--line-height: 1.125rem;
  --text-sm: 0.875rem;    --text-sm--line-height: 1.25rem;
  --text-base: 1rem;      --text-base--line-height: 1.5rem;
  --text-lg: 1.125rem;    --text-lg--line-height: 1.625rem;
  --text-xl: 1.375rem;    --text-xl--line-height: 1.875rem;
  --text-2xl: 1.75rem;    --text-2xl--line-height: 2.25rem;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
  --shadow-overlay: 0 4px 16px rgb(0 0 0 / 0.16);
  --ease-ui: cubic-bezier(0.2, 0, 0, 1);
}
@layer base {
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
}
```

### Contrast

WCAG 2.x relative luminance formula. Every pair passes (**M**).

| Pair | Minimum | Light | Dark |
|---|---|---|---|
| `text` on `bg` | 4.5 | 15.79 | 15.63 |
| `text` on `surface` | 4.5 | 17.05 | 14.26 |
| `text` on `sunken` | 4.5 | 14.45 | 16.52 |
| `text-2` on `bg` | 4.5 | 7.60 | 9.21 |
| `text-2` on `surface` | 4.5 | 8.21 | 8.40 |
| `text-2` on `sunken` | 4.5 | 6.96 | 9.73 |
| `text-3` on `bg` | 4.5 | 5.65 | 6.41 |
| `text-3` on `surface` | 4.5 | 6.10 | 5.85 |
| `text-3` on `sunken` | 4.5 | 5.17 | 6.77 |
| `on-brand` on `brand` | 4.5 | 5.14 | 5.14 |
| `on-brand` on `brand-hover` | 4.5 | 6.88 | 6.00 |
| `on-brand` on `brand-active` | 4.5 | 8.58 | 6.88 |
| `brand-text` on `bg` | 4.5 | 6.37 | 8.93 |
| `brand-text` on `surface` | 4.5 | 6.88 | 8.14 |
| `on-select` on `select` | 4.5 | 6.09 | 7.47 |
| `text` on `select-subtle` | 4.5 | 14.88 | 11.99 |
| `select` on `surface` | 4.5 | 6.09 | 7.92 |
| `select` on `select-subtle` | 3 | 5.31 | 6.66 |
| `danger` on `surface` | 4.5 | 7.47 | 8.26 |
| `danger` on `danger-subtle` | 4.5 | 6.73 | 7.95 |
| `success` on `surface` | 4.5 | 6.28 | 9.16 |
| `success` on `success-subtle` | 4.5 | 5.73 | 8.46 |
| `warning` on `surface` | 4.5 | 7.48 | 9.96 |
| `warning` on `warning-subtle` | 4.5 | 6.89 | 9.00 |
| `text` on `danger-subtle` | 4.5 | 15.35 | 13.73 |
| `text` on `success-subtle` | 4.5 | 15.56 | 13.16 |
| `text` on `warning-subtle` | 4.5 | 15.70 | 12.89 |
| `control` on `surface` | 3 | 3.96 | 4.15 |
| `control` on `bg` | 3 | 3.66 | 4.55 |
| `focus` on `bg` | 3 | 5.64 | 8.68 |
| `focus` on `surface` | 3 | 6.09 | 7.92 |
| `focus` on `sunken` | 3 | 5.16 | 9.17 |
| `brand` on `bg` | 3 | 4.76 | 3.56 |
| `brand` on `surface` | 3 | 5.14 | 3.25 |

`border` is decorative and has no contrast requirement; anything whose edge identifies it as a control uses `control`. The existing input border `slate-300` is 1.48:1 on white (**M**).

### Use

| Token | Use | Never |
|---|---|---|
| `brand` | The one primary action; the wordmark's mark | Selection, links, icons, errors |
| `select` | Selected pages, chosen option, checked boxes, active editor tool, editor handles | Buttons that act |
| `danger` | Error icon and text; label of a delete action | Large fills |
| `success` / `warning` | Icon in the done state / limits the user must know first | Decoration |
| `sunken` | Area behind pages, active navigation row | Cards |
| `text-3` | Page numbers, sizes | Instructions |

- Destructive confirm buttons use the neutral button with `danger` text. This keeps brand red from meaning two things.
- PDF pages stay as they are in dark mode. Only 68 Invert changes page colour.
- Components use semantic utilities (`bg-surface`), so `dark:` variants are not needed.
- Set `data-theme` before first paint from a small same-origin script file. The page policy (`index.html:13`, `script-src 'self'`) blocks an inline script. Resolve "Theo hệ thống" there and update `theme-color` to `surface`.
- `text-2` as a colour gives the utility `text-text-2`. Accept it or rename the roles before migration, not after.

### Type

| Font | Licence | latin + vietnamese, variable woff2 | Vietnamese glyphs | Tabular digits |
|---|---|---|---|---|
| **IBM Plex Sans** (chosen) | OFL-1.1 | 58.9 KB | Complete | Default |
| Hanken Grotesk | OFL-1.1 | 44.0 KB | Complete | Default |
| Inter | OFL-1.1 | 58.7 KB | Complete | With `tabular-nums` |
| Public Sans | OFL-1.1 | 34.5 KB | Complete | With `tabular-nums` |
| Source Sans 3 | OFL-1.1 | 39.2 KB | Complete | Default |
| Geist | OFL-1.1 | 37.4 KB | Complete, no ₫ | With `tabular-nums` |
| Be Vietnam Pro | OFL-1.1 | 32.7 KB per static weight | Complete | None in the package tested |

**M**: sizes from the Fontsource 5.3 packages; 155 characters (all precomposed Vietnamese letters plus punctuation) rendered in Chrome with two different fallbacks and compared. None of the fonts has `→`, so use an icon. Licences are as declared in the npm packages.

Plex is chosen because its digits align without extra CSS, its `I`, `l` and `1` differ (useful in file names), and Source Sans 3 is what Smallpdf serves. Package: `@fontsource-variable/ibm-plex-sans`; import only the latin and vietnamese subsets, normal style. Ship its licence file. `font-src 'self'` already permits it. Text written into PDFs needs a separate TTF/OTF decision.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `text-xs` | 13 / 18 | 400 | Page numbers, sizes. Smallest size allowed |
| `text-sm` | 14 / 20 | 400 | Descriptions, help |
| `text-base` | 16 / 24 | 400, 500 names, 600 buttons | Body, controls. Inputs stay 16 so iOS does not zoom (**A**) |
| `text-lg` | 18 / 26 | 600 | Section and dialog headings |
| `text-xl` | 22 / 30 | 600 | Page title |
| `text-2xl` | 28 / 36 | 600 | Page title on empty simple tools at 768 and up |

Vietnamese stacked marks need room: line height never below 1.28, no negative tracking, no all caps.

### Space, shape, focus, motion

| Item | Value |
|---|---|
| Spacing | Tailwind 4 px base: 4, 8, 12, 16, 24, 32, 48 |
| Page edge | 16 below 768, 24 at 768, 32 from 1024 |
| Content width | 1280 homepage, 720 simple tool, full width for grid and editor |
| Radius | 4 thumbnails and checkboxes, 6 controls and rows, 10 dialogs and sheet tops. No pills |
| Border | 1 px `border` between regions, 1 px `control` on inputs and secondary buttons |
| Shadow | `shadow-overlay` on menus, dialogs, sheets and a dragged page only |
| Focus | 2 px `focus`, 2 px offset. The offset is required: blue directly on brand red is 1.18:1 (**M**) |
| Motion | 120 ms colour, 180 ms sheets and menus, `ease-ui`, opacity and transform only. Reduced motion: no movement |
| Icons | lucide-react, 20 px, stroke 1.75, `text-2`. Always beside a label, except back, undo, redo, more, close and zoom |

## 3. Layouts

Breakpoints: 768 and 1024. Below 1024, settings are in a sheet; from 1024 they are a 320 px side panel. Drawings show structure, not scale.

### 3.1 Homepage

A throwaway mock with the real Vietnamese names and these tokens gave (**M**):

| Width | First tool at | Tools on the first screen | Page height | Wrapped names |
|---|---|---|---|---|
| 360x740 | 321 px (now 565) | 7 (now 0 complete) | 2,895 px for 44 tools (now 2,842 for 7) | 0 |
| 768x1024 | 269 px | 17 | 2,131 px | 0 |
| 1440x900 | 236 px | 17 | 1,978 px | 0 |

```
360                                 768
+--------------------------------+  +----------------------------------------------+
| PDF Tools  By KimHuu    [Menu] |  | PDF Tools  By KimHuu                  [Menu] |
+--------------------------------+  +----------------------------------------------+
| Công cụ PDF                    |  | Công cụ PDF                                  |
| [Tìm công cụ, ví dụ: nén pdf…] |  | [Tìm công cụ, ví dụ: nén pdf…      ] [Mở tệp]|
| [           Mở tệp           ] |  | Sắp xếp trang | Tối ưu và sửa | Chuyển s…    |
| Sắp xếp trang | Tối ưu và s…   |  +----------------------------------------------+
+--------------------------------+  | Sắp xếp trang                                |
| Sắp xếp trang                  |  | [i] Gộp PDF            [i] Tách PDF          |
| [i] Gộp PDF                    |  |     Ghép nhiều tệp…        Chia một tệp…     |
| [i] Tách PDF                   |  | [i] Sắp xếp trang      [i] Trích trang       |
| [i] Sắp xếp trang              |  |     Đổi thứ tự…            Lưu các trang…    |
| Tối ưu và sửa                  |  | Tối ưu và sửa                                |
| [i] Giảm dung lượng            |  | [i] Giảm dung lượng    [i] Sửa tệp lỗi       |
+--------------------------------+  +----------------------------------------------+

1440
+------------------------------------------------------------------------------------+
| PDF Tools  By KimHuu                                                        [Menu] |
+------------------------------------------------------------------------------------+
|  Công cụ PDF                                                                       |
|  [Tìm công cụ, ví dụ: nén pdf…                                        ] [Mở tệp]   |
|  Sắp xếp trang     Sắp xếp trang                                                   |
|  Tối ưu và sửa     [i] Gộp PDF            [i] Tách PDF           [i] Sắp xếp trang |
|  Chuyển sang PDF       Ghép nhiều tệp…        Chia một tệp…          Đổi thứ tự…   |
|  Chuyển từ PDF     [i] Trích trang        [i] Xóa trang          [i] Xoay trang    |
|  Chỉnh sửa         Tối ưu và sửa                                                   |
|  Bảo mật           [i] Giảm dung lượng    [i] Sửa tệp lỗi        [i] Chỉnh thẳng…  |
+------------------------------------------------------------------------------------+
```

- Category tabs scroll sideways below 1024 and stick under the header. They jump to a section; they do not filter, so nothing is hidden.
- Row height is 48 without a description, 60-64 with one. Descriptions are hidden below 768 but shown in search results.
- Search replaces the sections with one flat list. Enter opens the first result. No results: "Không có công cụ nào khớp với “…”" and a clear button.
- "Đã ghim" and "Dùng gần đây" come first when they have content. A new visitor does not see empty groups.

### 3.2 Simple tool (merge, compress, conversions)

```
360 empty              360 with files          768 / 1440 with files
+--------------------+ +---------------------+ +------------------------------------------+
| PDF Tools   [Menu] | | PDF Tools    [Menu] | | PDF Tools  By KimHuu              [Menu] |
| < Gộp PDF      [*] | | < Gộp PDF       [*] | | < Gộp PDF                            [*] |
| Ghép nhiều tệp PDF | | 3 tệp, 24 trang     | | 3 tệp, 24 trang, 8,2 MB     [Thêm tệp]   |
| theo thứ tự…       | | [=] [p] Hợp đồng.pdf| | +--------------------------------------+ |
| +----------------+ | |     8 trang   [^][v]| | |[=] [p] Hợp đồng.pdf  8 trang [^][v][x]| |
| | [ Chọn tệp ]   | | | [=] [p] Phụ lục.pdf | | |[=] [p] Phụ lục.pdf  12 trang [^][v][x]| |
| | hoặc dán tệp   | | |     12 trang  [^][v]| | |[=] [p] Biên bản.pdf  4 trang [^][v][x]| |
| +----------------+ | | [+ Thêm tệp]        | | +--------------------------------------+ |
| Tối đa … MB        | | Cách ghép: Nối tiếp | | Cách ghép    (o) Nối tiếp ( ) Xen kẽ     |
|                    | +---------------------+ | Tên tệp      [Hợp đồng_gộp        ].pdf  |
|                    | | [     Gộp PDF     ] | |                              [ Gộp PDF ] |
+--------------------+ +---------------------+ +------------------------------------------+
```

- One 720 px column at 768 and 1440. Extra width stays empty; a file list does not improve when stretched.
- After the first file the drop area collapses to "Thêm tệp". The whole window still accepts drops.
- On 360 the remove action is in the row's more menu, so each row has the handle, up, down and more.
- File name defaults to the first file's name plus a suffix, and is optional to edit.
- Limits appear before file choice and come from configuration.
- Compress shows result size and saving. If the result is not smaller: "Tệp này đã được nén tốt. Bản gốc được giữ nguyên."

### 3.3 Page-grid tool (organize, extract, remove, rotate)

In the mock, 3 columns fit at 360 with 104 x 166 px tiles, 9 pages visible, and the five selection actions fit in one row (**M**).

```
360                         768                                1440
+-------------------------+ +--------------------------------+ +----------------------------------------------+
| < Sắp xếp trang [u][r][:]| | < Sắp xếp trang     [u][r] [:] | | < Sắp xếp trang  Hợp đồng.pdf      [u][r] [:]|
+-------------------------+ +--------------------------------+ +-----------------------------------+----------+
| Hợp đồng.pdf, 24 trang  | | Hợp đồng.pdf, 24 trang         | | [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ][ 6 ]    | Đã chọn 2|
| +-----+ +=====+ +=====+ | | [ 1 ][ 2 ][ 3 ][ 4 ][ 5 ]      | |                                   | Di chuyển|
| |     | |  v  | |  v  | | |                                | | [ 7 ][ 8 ][ 9 ][10 ][11 ][12 ]    | Xoay     |
| +-----+ +=====+ +=====+ | | [ 6 ][ 7 ][ 8 ][ 9 ][10 ]      | |                                   | Chèn     |
|    1       2       3    | |                                | | [13 ][14 ][15 ][16 ][17 ][18 ]    | Xóa      |
| +-----+ +-----+ +-----+ | | [11 ][12 ][13 ][14 ][15 ]      | |                                   |          |
+-------------------------+ +--------------------------------+ |                                   | Tên tệp  |
| Bỏ chọn(2) Di chuyển    | | Bỏ chọn (2) Di chuyển Xoay     | |                                   | [      ] |
| Xoay  Chèn  Xóa         | | Chèn  Xóa          [ Lưu PDF ] | |                                   |[Lưu PDF] |
| [       Lưu PDF       ] | +--------------------------------+ +-----------------------------------+----------+
+-------------------------+
```

- Header and action area are fixed; only the grid scrolls. `sunken` background.
- With nothing selected the bar shows "Chọn trang", "Chọn tất cả" and "Chèn".
- Extract and Remove use the same screen with a different primary action: "Lưu 3 trang", "Xóa 3 trang". Remove adds "Tìm trang trắng".
- Tile label is the current position. If the page has moved, add "gốc 7" below it.
- Virtualize the grid above 50 pages.

### 3.4 Editor workspace (edit, annotate, sign, forms, redact, crop, viewer)

```
360                         768                                1440
+-------------------------+ +--------------------------------+ +---------------------------------------------------+
| < Sửa PDF    [u][r][Lưu]| | < Sửa PDF          [u][r] [Lưu]| | < Sửa PDF  Hợp đồng.pdf            [u][r]   [ Lưu ]|
+-------------------------+ +--------------------------------+ +------+---------------------------------+----------+
|  +-------------------+  | | Chọn  Chữ  Ảnh  Hình  Liên kết | | [ 1 ]| Chọn Chữ Ảnh Hình Liên kết      | Chữ      |
|  |                   |  | +--------------------------------+ | [ 2 ]|  +---------------------------+  | Cỡ  [12] |
|  |   page            |  | |   +------------------------+   | | [ 3 ]|  |                           |  | Màu [  ] |
|  |     [selected]    |  | |   |  page                  |   | | [ 4 ]|  |   page                    |  | Căn lề   |
|  |                   |  | |   |                        |   | |      |  |                           |  | X   Y    |
|  +-------------------+  | |   +------------------------+   | |      |  +---------------------------+  | Rộng Cao |
|       [ 3 / 24 ]        | |     [ 3 / 24 ]    [-] 100% [+] | |      |     3 / 24     [-] 100% [+]     | [Xóa]    |
+-------------------------+ +--------------------------------+ +------+---------------------------------+----------+
| Chọn Chữ Ảnh Hình Thêm  | | sheet: properties of selection | 
+-------------------------+ +--------------------------------+ 
```

- 360: selecting an object opens a non-modal sheet at most 40% high, and the canvas scrolls so the object stays visible. The page number opens the thumbnail sheet.
- 1440: thumbnails 120 px, properties 280 px. Both can be collapsed.
- The panel is titled by what is selected, and is empty of controls when nothing is.
- Each tool shows only its own set: Annotate has highlight, underline, draw, note; Sign has signature, initials, date, text; Create form has field types; Crop has one frame and four number fields; Viewer has search, zoom, print.
- Redact has two explicit steps: mark areas, then "Xóa vĩnh viễn {n} vùng" with upload consent. Marks are outlined, not solid black, until applied, so they cannot be mistaken for finished redaction.

### 3.5 Workflow builder (`#/workflows`)

A vertical ordered list, not a node canvas: workflows here are linear.

```
360                         768 / 1440
+-------------------------+ +--------------------------------------------------------------+
| < Quy trình      [u][r] | | < Quy trình                                          [u][r]  |
| Tên [Nộp hồ sơ        ] | | Tên [Nộp hồ sơ          ]            | Bước 2: Số trang      |
| 1 Gộp PDF        [^][v] | | 1 Gộp PDF                 [^][v][x]  | Vị trí  [Dưới, giữa]  |
|   Nối tiếp          [:] | |   Nối tiếp                           | Bắt đầu [1]           |
| 2 Số trang       [^][v] | | 2 Số trang                [^][v][x]  |                       |
|   Dưới, giữa        [:] | |   Dưới, giữa                         |                       |
| 3 Giảm dung lượng[^][v] | | 3 Giảm dung lượng         [^][v][x]  |                       |
|   Vừa               [:] | |   Vừa                                |                       |
| [+ Thêm bước]           | | [+ Thêm bước]                        |                       |
+-------------------------+ +--------------------------------------------------------------+
| [Lưu]  [ Chọn tệp ]     | |                                    [Lưu]  [ Chọn tệp và chạy ]|
+-------------------------+ +--------------------------------------------------------------+
```

- "Thêm bước" lists only tools that accept the previous step's output and need no manual page work.
- Settings are a panel from 1024 and a sheet below it.
- If any step uploads, consent names the steps and appears once per run. In local-only mode those steps cannot be added.
- Saved workflows stay on the device. Passwords are never saved; that step asks at run time.

### 3.6 States

The state replaces the action area or the content. The tool header does not move.

```
Processing                    Done                          Error
+--------------------------+  +--------------------------+  +--------------------------+
| Đang gộp tệp 2 / 3       |  | (v) Đã gộp 3 tệp         |  | (!) Không mở được        |
| [=========-------]  58%  |  | Hợp đồng_gộp.pdf, 8,1 MB |  |     Phụ lục.pdf          |
|                  [ Hủy ] |  | [ Tải xuống ]            |  | Tệp có mật khẩu.         |
+--------------------------+  | Làm tiếp với tệp này  v  |  | [Nhập mật khẩu] [Bỏ tệp] |
                              | Làm tệp khác             |  +--------------------------+
                              +--------------------------+

Upload consent (above the action)          Backend waking up
+---------------------------------------+  +---------------------------------------+
| Việc này cần tải Hợp đồng.docx        |  | Đang khởi động máy chủ                |
| (2,4 MB) lên máy chủ của PDF Tools.   |  | Thường mất khoảng 1 phút.             |
| Tệp được xóa sau khi xử lý, chậm nhất |  | Tệp chưa được gửi đi.          0:24   |
| {n} phút.            Tìm hiểu thêm    |  |                               [ Hủy ] |
| [   Tải lên và chuyển sang PDF   ]    |  +---------------------------------------+
+---------------------------------------+
```

| State | Behaviour |
|---|---|
| Empty | Name, one-line description, file picker, limits. Nothing else |
| Loading file | Rows appear at once with the name; page count and thumbnail fill in |
| Processing | Name the step. Percentage only when real; otherwise a step name and a moving bar. Cancel is always present and keeps files and settings |
| Done | Inline, no toast. Download is primary. Focus moves to the result heading. No automatic download. "Làm tiếp với tệp này" lists compatible tools and carries the file over |
| Partly done (batch) | Counts of done and failed, reason per row, "Thử lại tệp lỗi" |
| Error | What happened to which file, then the action that fixes it. Settings are kept |
| Consent | The labelled button is the consent, for each upload. No preticked box, no "remember". Tools with a browser option start on it; the server option states why it may be better |
| Waking up | Check readiness first and upload only when ready. Show nothing for 3 s, then the panel with elapsed time. After 90 s offer "Thử lại" and, where one exists, the browser option |
| Backend unavailable | "Không kết nối được máy chủ." Browser tools are unaffected. Never replace the result with a lesser one silently |
| Offline | Server tools: "Bạn đang ngoại tuyến. Công cụ này cần mạng." Browser tools show nothing |

Render Free stops a service after 15 minutes without traffic and takes about one minute to start (**D** https://render.com/docs/free). A readiness request without file data may start when the user picks a file for a server tool, which hides part of the wait. Local-only mode sends no such request.

Local-only mode hides the 11 server-only tools and ends the homepage list with: "11 công cụ cần tải tệp lên đang được ẩn. Hiện lại". A direct link to a hidden tool explains this and offers the switch.

## 4. Components

### Global interaction rules

| Topic | Rule |
|---|---|
| Targets | 44 x 44 px, 8 px between neighbours. WCAG 2.2 AA minimum is 24 px (**D** https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Desktop category rail may be 36 px high |
| Dragging | Every drag has a tap and a keyboard alternative (WCAG 2.2 SC 2.5.7, AA; **D** https://github.com/w3c/wcag/blob/main/guidelines/sc/22/dragging-movements.html) |
| Focus | Fixed bars must not cover it: set `scroll-padding` to bar heights (WCAG 2.2 SC 2.4.11, AA; **D** https://github.com/w3c/wcag/blob/main/guidelines/sc/22/focus-not-obscured-minimum.html) |
| Safe areas | Add `viewport-fit=cover`; bars add `env(safe-area-inset-*)` to their padding |
| Heights | `dvh` for app screens |
| Virtual keyboard | Bottom bars must not sit over the field. `interactive-widget=resizes-content` exists (**D** https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport) but do not rely on it alone; also use `visualViewport`. Hide the tool bar while typing and keep "Xong" |
| Keyboard types | `inputmode="numeric"` for page counts; `text` for ranges such as `1-3, 8`, since numeric pads may lack hyphen and comma |
| Drag or scroll | Mouse: drag starts after 8 px (as now). Touch: long press 250 ms with 8 px tolerance, otherwise the gesture scrolls. A visible handle drags at once with `touch-action: none` on the handle only |
| Edge scroll | Auto-scroll within 48 px of the edge while dragging |
| Zoom | Pinch zoom of the page is never disabled |
| Leaving | Warn only when edits exist that were not downloaded |
| Live updates | Status in `role="status"`, announced at start, about every 25% and at the end. Errors use `role="alert"` |

### Inventory

| Component | Behaviour | Keyboard | Touch and small screens |
|---|---|---|---|
| Button | Primary, secondary, quiet. One primary per screen. Label is a verb plus object. If it cannot run, stay enabled and say what is missing | Enter, Space | 44 high; main action 48 and full width below 768 |
| IconButton | Only the icons listed in section 2. Accessible name; tooltip on hover and focus | Enter, Space | 44 square |
| ToolRow | A link: icon, name, description | Tab, Enter; opens in a new tab as a normal link | Whole row is the target |
| ToolSearch | Folded match over names, aliases, descriptions | Down and Up move, Enter opens, Esc clears | Full screen when opened from the header |
| FilePicker | Drop, choose, paste. Lists accepted types and limits. Rejects per file, keeps the valid ones | Enter on the button; Ctrl/Cmd+V | No mention of dragging on touch devices |
| FileList | Handle, first-page thumbnail, name truncated in the middle so the ending stays visible | Space lifts, arrows move, Space drops, Esc cancels; up/down buttons | Handle plus up/down buttons; remove in more menu |
| PageGrid | Tap toggles selection. Order number under each page | Arrows move focus, Space selects, Shift+arrow extends, Ctrl/Cmd+A, Delete, R rotates, Alt+arrow moves | Tap selects, long press then drag moves the whole selection |
| MoveDialog | "Di chuyển đến sau trang [ ]", plus Đầu and Cuối. The non-drag path for long files | Enter confirms | Sheet |
| SelectionBar | Fixed height so the grid does not jump. Actions apply to the selection | Toolbar with arrow keys | Above the primary action, one row at 360 |
| ActionBar | Fixed primary action; becomes progress, then result | Last in reading order | Bottom, with safe area |
| SettingsPanel / Sheet | Same form in both. Common options visible, the rest under "Thêm tùy chọn" | Sheet traps focus when modal, Esc closes, focus returns | Close button always present; swipe down is extra. Max 85% high, 40% in the editor. `overscroll-behavior: contain` |
| Segmented choice | 2-4 short options; more than 4 uses a select | Radio group with arrows | Stack vertically when labels do not fit |
| PageRangeField | Accepts `1-3, 8, 10-`. Shows the resulting count. Error under the field | Text input | Can also pick pages in a grid sheet |
| NumberField | Unit in the label. Millimetres by default, not points | Up/Down 1, Shift 10 | 44 px minus and plus |
| EditorCanvas | Page is the scroll surface. Selected object gets a 2 px `select` outline | Tab goes through objects, arrows move 1, Shift 10, Alt+arrow resizes, Delete, Esc deselects | One finger scrolls unless on a selected object or a drawing tool is active; two fingers pan and zoom. Handles look 12 px, respond at 44 |
| Position fields | X, Y, width, height for any object, crop frame or field: the non-drag path | Standard inputs | In the properties sheet |
| SignatureDialog | Draw, Gõ, Tải ảnh. Stored only if the user chooses, on the device | Typed and image options replace drawing | Full screen; drawing area does not scroll; Xóa and Hoàn tác |
| CameraCapture | Live view, one shutter, page count. Corner handles with a magnified corner view | Corner selected by Tab, moved by arrows | Thumb-reachable shutter; if permission fails, offer image choice |
| Undo | Delete, reorder, rotate and edits are undoable, so no confirm dialog. Show "Đã xóa 3 trang. Hoàn tác" in the status line | Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z | Header buttons |
| Dialog | Only for decisions that cannot be undone or need input. Never for information | Focus trapped, Esc closes, focus returns | Becomes a sheet below 768 |
| Status line | One line in the action area. Replaces toasts | Not focusable; its action is | Does not cover content |
| ConsentPanel | Section 3.6 | Reads before the button it governs (`aria-describedby`) | Directly above the button |
| Progress | Value or step; Hủy | Focus stays on Hủy | In the ActionBar |
| Menu, Select, Checkbox, Switch, Tabs | react-aria-components defaults with tokens | Library behaviour | Menus become sheets below 768 when over 6 items |

Shortcut keys apply only while focus is outside text fields. Shortcuts are listed under "Phím tắt" in the more menu.

## 5. Copy

### Rules

1. Say what happens, to which file. Sentence case, no exclamation marks, no emoji.
2. Vietnamese: "tệp" (not "file"), "trang", "tải lên", "tải xuống", "xóa", "lưu". Address the user as "bạn", or omit it. No "Oops", "Vui lòng" only when asking for a wait.
3. The same verb through the flow: button "Gộp PDF", progress "Đang gộp", result "Đã gộp".
4. Do not name libraries, engines, workers, CropBox, metadata, rasterize, API or backend. "Máy chủ" is allowed because uploading matters to the user. Standard names (PDF/A, A4, CSV, JSON, Markdown) are allowed.
5. Mention where a file is processed only when it is uploaded. Browser tools say nothing.
6. An error has a cause and a next step. When the cause is unknown, say so.
7. State a limit of the result before the user starts, such as slides made of images.
8. Never use "coming soon". A capability that is not finished is not listed.
9. Numbers, sizes and dates use `Intl` with the active language: `8,2 MB` in vi, `8.2 MB` in en. No vi plural forms; en needs one/other. Keep a space that does not break before units.
10. English buttons use sentence case, for consistency with Vietnamese.

### Common actions

| Key | vi | en |
|---|---|---|
| choose_file / choose_files | Chọn tệp / Chọn các tệp | Choose file / Choose files |
| add_files | Thêm tệp | Add files |
| or_paste | hoặc dán tệp | or paste a file |
| drop_here | Thả tệp để mở | Drop to open |
| choose_task | Chọn việc cần làm với tệp này | Choose what to do with this file |
| cancel / close / done | Hủy / Đóng / Xong | Cancel / Close / Done |
| undo / redo | Hoàn tác / Làm lại | Undo / Redo |
| select_all / clear_selection | Chọn tất cả / Bỏ chọn ({n}) | Select all / Clear ({n}) |
| move / rotate / insert / delete | Di chuyển / Xoay / Chèn / Xóa | Move / Rotate / Insert / Delete |
| move_after | Di chuyển đến sau trang | Move after page |
| save_pdf | Lưu PDF | Save PDF |
| download / download_zip | Tải xuống / Tải tất cả (ZIP) | Download / Download all (ZIP) |
| continue_with | Làm tiếp với tệp này | Continue with this file |
| start_over | Làm tệp khác | Start with another file |
| more_options | Thêm tùy chọn | More options |
| file_name | Tên tệp | File name |
| pin / unpin | Ghim công cụ / Bỏ ghim | Pin tool / Unpin tool |
| recent / pinned | Dùng gần đây / Đã ghim | Recent / Pinned |
| theme | Giao diện: Theo hệ thống, Sáng, Tối | Theme: System, Light, Dark |
| retry / try_browser | Thử lại / Xử lý trên máy này | Try again / Use this device instead |

"Làm lại" now means Redo. The existing reset button uses the same words (`src/components/Feedback.tsx:223`) and must become "Làm tệp khác".

### Status

| Key | vi | en |
|---|---|---|
| opening | Đang mở {name} | Opening {name} |
| merging | Đang gộp tệp {i} / {n} | Merging file {i} of {n} |
| uploading | Đang tải lên {percent}% | Uploading {percent}% |
| queued | Đang chờ đến lượt | Waiting for a turn |
| processing_server | Máy chủ đang xử lý | The server is processing your file |
| cancelled | Đã hủy. Tệp và tùy chọn vẫn còn. | Cancelled. Your files and settings are still here. |
| merged | Đã gộp {n} tệp | {n} files merged |
| compressed | Giảm từ {a} xuống {b} | Reduced from {a} to {b} |
| not_smaller | Tệp này đã được nén tốt. Bản gốc được giữ nguyên. | This file is already well compressed. The original was kept. |
| pages_deleted | Đã xóa {n} trang. Hoàn tác | {n} pages deleted. Undo |
| batch_partial | Xong {a} tệp, {b} tệp bị lỗi | {a} files done, {b} failed |

### Errors

| Key | vi | en |
|---|---|---|
| wrong_type | {name} không phải tệp PDF. Hãy chọn tệp khác. | {name} is not a PDF. Choose another file. |
| too_large | {name} nặng {size}. Giới hạn là {max}. | {name} is {size}. The limit is {max}. |
| too_large_device | Tệp này có thể quá lớn cho trình duyệt của bạn. Hãy tách nhỏ tệp hoặc dùng máy tính. | This file may be too large for your browser. Split it first, or use a computer. |
| password_needed | {name} có mật khẩu. Nhập mật khẩu để mở. | {name} has a password. Enter it to open the file. |
| password_wrong | Mật khẩu không đúng. Kiểm tra lại chữ hoa và chữ thường. | Wrong password. Check upper and lower case. |
| damaged | {name} bị hỏng nên không mở được. Thử công cụ Sửa tệp lỗi. | {name} is damaged and cannot be opened. Try Repair PDF. |
| range_invalid | Trang {x} không có trong tệp. Tệp có {n} trang. | Page {x} does not exist. The file has {n} pages. |
| need_two | Thêm ít nhất một tệp nữa để gộp. | Add at least one more file to merge. |
| cannot_delete_all | Cần giữ lại ít nhất một trang. | Keep at least one page. |
| no_text | Tệp này không có chữ để lấy. Có thể đây là bản quét. | This file has no text to extract. It may be a scan. |
| no_tables | Không tìm thấy bảng nào trong tệp. | No tables were found in this file. |
| camera_denied | Trình duyệt chưa được phép dùng camera. Cho phép trong cài đặt trang, hoặc chọn ảnh có sẵn. | Camera access is blocked. Allow it in site settings, or choose existing photos. |
| server_waking | Đang khởi động máy chủ. Thường mất khoảng 1 phút. Tệp chưa được gửi đi. | Starting the server. This usually takes about a minute. Your file has not been sent. |
| server_down | Không kết nối được máy chủ. Thử lại sau ít phút. | Cannot reach the server. Try again in a few minutes. |
| server_busy | Máy chủ đang bận. Thử lại sau {n} phút. | The server is busy. Try again in {n} minutes. |
| server_timeout | Xử lý quá lâu nên đã dừng. Thử với tệp nhỏ hơn. | This took too long and was stopped. Try a smaller file. |
| offline | Bạn đang ngoại tuyến. Công cụ này cần mạng. | You are offline. This tool needs a connection. |
| unknown | Không hoàn tất được và chưa rõ nguyên nhân. Tệp gốc không bị thay đổi. | This did not finish and the cause is unknown. Your original file is unchanged. |

### Consent, limits and safety

| Key | vi | en |
|---|---|---|
| consent | Việc này cần tải {name} ({size}) lên máy chủ của PDF Tools. Tệp được xóa sau khi xử lý, chậm nhất {n} phút. | This needs to upload {name} ({size}) to the PDF Tools server. The file is deleted after processing, within {n} minutes at most. |
| consent_button | Tải lên và chuyển sang PDF | Upload and convert to PDF |
| server_option | Dùng máy chủ để nén mạnh hơn. Cần tải tệp lên. | Use the server for stronger compression. Requires an upload. |
| delete_now / deleted | Xóa khỏi máy chủ ngay / Đã xóa khỏi máy chủ | Delete from server now / Deleted from server |
| local_only | Chỉ xử lý trên máy này | Process on this device only |
| local_only_help | Ẩn các công cụ cần tải tệp lên. | Hides tools that need an upload. |
| local_only_blocked | Công cụ này cần tải tệp lên, nhưng bạn đang bật chế độ chỉ xử lý trên máy này. | This tool needs an upload, and you have chosen to process on this device only. |
| crop_warning | Phần bị cắt chỉ được ẩn đi và vẫn có thể lấy lại. Để xóa hẳn, dùng Che và xóa nội dung. | The cropped area is hidden, not deleted, and can be recovered. To remove it, use Redact PDF. |
| redact_confirm | Xóa vĩnh viễn {n} vùng. Tệp mới sẽ không còn nội dung này. | Permanently remove {n} areas. The new file will not contain this content. |
| password_warning | Hãy lưu lại mật khẩu. Chúng tôi không thể khôi phục mật khẩu này. | Save this password. We cannot recover it. |
| permissions_note | Một số ứng dụng có thể bỏ qua các giới hạn này. | Some apps may ignore these limits. |
| sign_note | Đây là hình chữ ký, không phải chữ ký số. | This is an image of a signature, not a digital signature. |
| ppt_note | Mỗi trang thành một ảnh trên slide. Chữ trên slide không sửa được. | Each page becomes an image on a slide. Text on slides cannot be edited. |
| convert_note | Bố cục phức tạp có thể thay đổi. Kiểm tra lại trước khi gửi. | Complex layouts may change. Check the result before sending it. |

The consent and deletion lines are promises. Publish them only when the backend enforces them, with `{n}` read from its configuration.

## 6. Not verified

- No physical phone, screen reader, iOS Safari or Firefox was used. Touch timings, safe areas and keyboard handling are proposals.
- Only the homepage and Organize layouts were mocked. The simple tool, editor and workflow layouts are drawings.
- The mock used Vietnamese. English names were not measured.
- No user testing. Category names, merged tools and search ranking are judgements.
- The deletion time, size limits and which hybrid tools gain from the server depend on the backend work.

## Recommendations for the coordinator

1. Adopt the 44-tool list and slugs as the typed registry before any tool work starts. Include category, aliases, capability IDs, accepted types and where it runs. Homepage, search, workflows and the drop chooser all read from it.
2. Build the four templates first (simple, page grid, editor, workflow) with a fixed action area. The buried primary action is the largest measured problem today.
3. Require the consent button and the "ready first, then upload" order in the server client itself, not in each tool, so no screen can upload silently.
4. Update the page policy together with the backend: `connect-src 'self'` (`index.html:13`) blocks requests to a separate Render origin. Remove the "no server" statements in the same change.
5. Move to semantic tokens and IBM Plex Sans in one early pass, before new screens copy `slate-*` and `brand-*` classes.
6. Put both languages in from the first component. All text, including announcements in `SortableGrid.tsx`, is currently written inline in Vietnamese.
7. Replace per-page buttons with selection plus one bar, and add MoveDialog so long documents can be reordered without dragging.
8. Rewrite the crop warning, name the redaction tool in it, and state the signature and PowerPoint limits before processing.
9. Add `viewport-fit=cover`, then test on one real Android phone and one iPhone before the editor is accepted.
10. List a tool only when it works end to end. Until then it is absent from the homepage and search.
