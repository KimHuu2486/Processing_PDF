<div align="center">

# PDF Tools

**Xử lý PDF riêng tư, ngay trên thiết bị.**<br>
*Private PDF processing, right in your browser.*

[![Deploy GitHub Pages](https://github.com/KimHuu2486/Processing_PDF/actions/workflows/pages.yml/badge.svg)](https://github.com/KimHuu2486/Processing_PDF/actions/workflows/pages.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)

[**Trải nghiệm ngay · Live Demo →**](https://kimhuu2486.github.io/Processing_PDF/)

Không tài khoản · Không quảng cáo · Không theo dõi<br>
*No account · No ads · No tracking*

</div>

![Giao diện trang chủ PDF Tools — PDF Tools home screen](docs/images/pdf-tools-home.png)

## Tại sao chọn PDF Tools? / Why PDF Tools?

PDF Tools là ứng dụng web để xem, chỉnh sửa và chuyển đổi PDF, có tiếng Việt và tiếng Anh. Phần lớn
công cụ xử lý tệp ngay trong trình duyệt. Một số chuyển đổi cần máy chủ tùy chọn, và ứng dụng luôn hỏi
trước khi tải tệp lên.

*PDF Tools is a web app for viewing, editing and converting PDFs, in Vietnamese and English. Most tools
process files in the browser. Some conversions need an optional server, and the app always asks before
it uploads a file.*

| | Tiếng Việt | English |
|---|---|---|
| **Riêng tư / Private** | Công cụ trên máy không gửi tệp đi đâu. | Tools that run on the device send files nowhere. |
| **Tức thì / Instant** | Không cần đăng ký hoặc đăng nhập. | No sign-up or login. |
| **Ngoại tuyến / Offline** | Công cụ trên máy vẫn chạy khi không có mạng, sau lần mở đầu tiên. | Tools on the device work without a network after the first visit. |
| **Dễ triển khai / Easy to host** | Chỉ là các tệp tĩnh; máy chủ là tùy chọn. | Static files; the server is optional. |

## Công cụ / Tools

| Nhóm / Group | Trên máy / On the device | Cần máy chủ / Needs the server |
|---|---|---|
| **Sắp xếp trang / Organize pages** | Gộp, tách, sắp xếp, trích, xóa và xoay trang / *Merge, split, organize, extract, remove and rotate pages* | |
| **Chỉnh sửa / Edit** | Sửa PDF, ghi chú, cắt lề, số trang và đầu, chân trang, hình mờ và nền, khổ giấy và lề, mục lục, thông tin tài liệu / *Edit, annotate, crop, page numbers, header and footer, watermark and background, page size and margins, bookmarks, document details* | |
| **Ký và biểu mẫu / Sign and forms** | Ký, điền và tạo biểu mẫu, cố định nội dung / *Sign, fill and create forms, flatten* | |
| **Chuyển sang PDF / Convert to PDF** | Ảnh, quét bằng camera, văn bản, HTML / *Images, camera scans, text, HTML* | Word, Excel, PowerPoint |
| **Chuyển từ PDF / Convert from PDF** | Ảnh, văn bản, PowerPoint / *Images, text, PowerPoint* | Word, Excel, HTML, PDF/A |
| **Tối ưu và sửa / Optimize and fix** | Giảm dung lượng, đổi màu trang / *Compress, page colors* | Sửa tệp lỗi, chỉnh thẳng trang, thêm cách giảm dung lượng / *Repair, deskew, more ways to compress* |
| **Bảo mật / Security** | Đặt và gỡ mật khẩu, che và xóa nội dung / *Protect, unlock, redact* | Làm sạch tệp / *Sanitize* |
| **Xem và tiện ích / View and utilities** | Xem, so sánh, bố cục in, tệp đính kèm, quy trình nhiều bước / *View, compare, print layout, attachments, workflows of several steps* | |

Bản trên GitHub Pages không có máy chủ, trừ khi bạn tự triển khai và kết nối. Khi đó các công cụ cần máy
chủ được ẩn.<br>
*The GitHub Pages version has no server unless you deploy and connect your own. Without one, the tools
that need it are hidden.*

## Quyền riêng tư & bảo mật / Privacy & Security

- Công cụ trên máy chỉ giữ tệp trong bộ nhớ của tab. Tệp và kết quả mất khi đóng tab.<br>
  *Tools on the device keep files only in the memory of the tab. Files and results are gone when it is
  closed.*
- Công cụ cần máy chủ hỏi trước mỗi lần tải lên. Máy chủ xóa tệp sau khi xử lý, chậm nhất sau 10
  phút. Chế độ chỉ xử lý trên máy chặn mọi lần tải lên.<br>
  *Tools that need the server ask before every upload. The server deletes the files after processing,
  at the latest after 10 minutes. Local-only mode blocks all uploads.*
- Trình duyệt lưu ngôn ngữ, giao diện, chế độ chỉ xử lý trên máy, công cụ đã ghim hoặc dùng gần đây, quy
  trình bạn lưu (gồm cả chữ gõ trong tùy chọn) và các tệp của ứng dụng. Hình chữ ký chỉ được lưu khi bạn
  chọn lưu. Mật khẩu, tên tệp và nội dung tệp không được lưu.<br>
  *The browser stores the language, theme, local-only mode, pinned or recent tools, workflows you save
  (with the text typed in their options) and the files of the app. Images of signatures are stored only if
  you choose to. Passwords, file names and file contents are not stored.*

Chi tiết và giới hạn / *Details and limits*: [docs/SECURITY.md](docs/SECURITY.md).

> [!WARNING]
> Không công cụ nào bảo đảm một tệp là an toàn. Hãy xem tệp từ nguồn lạ là nội dung không tin cậy, kể cả
> sau khi xử lý.<br>
> *No tool guarantees that a file is safe. Treat files from unknown sources as untrusted content, even
> after processing.*

## Quick Start

Yêu cầu / *Requirements*: **Node.js 24+**

```sh
npm install
npm run dev
```

Vite sẽ in URL development server ra terminal.<br>
*Vite will print the development server URL in your terminal.*

### Kiểm tra chất lượng / Quality checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
npm run test:e2e:server   # Docker
```

Xem / *See* [docs/TESTING.md](docs/TESTING.md) và / *and* [backend/README.md](backend/README.md#develop).

## Tech Stack

| Nhóm / Area | Công nghệ / Technologies |
|---|---|
| **UI** | React 19, TypeScript 5, Tailwind CSS 4, React Aria |
| **PDF** | @cantoo/pdf-lib, PDF.js |
| **Backend** (tùy chọn / *optional*) | Python 3.13, FastAPI, LibreOffice, qpdf, veraPDF |
| **Tooling** | Vite 8, Vitest 4, Playwright |

Kiến trúc / *Architecture*: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Triển khai GitHub Pages / GitHub Pages Deployment

1. Tạo public repository và push mã nguồn lên nhánh `main`.<br>
   *Create a public repository and push the source to `main`.*
2. Trong **Settings → Pages → Build and deployment**, chọn **GitHub Actions**.<br>
   *Under **Settings → Pages → Build and deployment**, select **GitHub
   Actions**.*
3. Workflow sẽ kiểm tra, build và publish thư mục `dist`.<br>
   *The workflow verifies, builds, and publishes the `dist` directory.*
4. Mở URL `https://<github-username>.github.io/<repository-name>/`.<br>
   *Open `https://<github-username>.github.io/<repository-name>/`.*

Bản build dùng đường dẫn tương đối nên chạy được dưới mọi tên repository.<br>
*The build uses relative paths, so it works under any repository name.*

## Máy chủ tùy chọn / Optional server

Backend chạy trong một container và thêm các công cụ ở cột bên phải của bảng trên. Cách triển khai:
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).<br>
*The backend runs in one container and adds the tools in the right column of the table above. To deploy
it, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).*

## Giới hạn & lưu ý an toàn / Limitations & Safety

> [!IMPORTANT]
> Cắt lề chỉ thay đổi vùng hiển thị (`CropBox`), không xóa dữ liệu ẩn. Để xóa thông tin nhạy cảm, hãy
> dùng **Che và xóa nội dung**.<br>
> *Cropping changes only the visible area (`CropBox`); it does not remove hidden data. Use **Redact PDF**
> to remove sensitive content.*

> [!NOTE]
> Không có OCR. Chữ ký là hình ảnh, không phải chữ ký số, và chữ ký số có sẵn mất hiệu lực khi tệp được
> sửa. Công cụ cần máy chủ nhận tệp tối đa 20 MB. Trong trình duyệt, tệp rất lớn có thể làm tab hết bộ
> nhớ.<br>
> *There is no OCR. Signatures are pictures, not digital signatures, and existing digital signatures
> become invalid when a file is changed. Tools that need the server take files of up to 20 MB. In the
> browser, very large files can exhaust the memory of the tab.*

## Giấy phép / License

MIT, xem / *see* [LICENSE](LICENSE). Thư viện đi kèm giữ giấy phép riêng của chúng.<br>
*The included libraries keep their own licences.*
