# <img src="public/icons/icon-192.png" width="36" alt=""> PDF Tools

Gộp, tách, chỉnh sửa và chuyển đổi PDF trên trình duyệt. Giao diện hỗ trợ tiếng Việt và tiếng Anh.

Merge, split, edit and convert PDFs in your browser. The interface is available in Vietnamese and English.

| Mở ứng dụng · Open the app | Xử lý tệp · File processing |
| --- | --- |
| [GitHub Pages](https://kimhuu2486.github.io/Processing_PDF/) | Chỉ trên thiết bị · Browser tools only |
| [Render](https://pdf-tools-kimhuu.onrender.com/) | Thêm Word ↔ PDF, Excel → PDF và sửa PDF lỗi · Also supports Word ↔ PDF, Excel → PDF and PDF repair |

![Trang chủ PDF Tools · PDF Tools home screen](docs/images/pdf-tools-home.png)

## Tệp của bạn được xử lý ở đâu?

Trên cả hai bản, các thao tác như sắp xếp trang, ghép ảnh thành PDF và nén mặc định đều chạy trên thiết bị.
Tệp lớn có thể làm trình duyệt hết bộ nhớ.

Công cụ cần máy chủ sẽ hỏi trước khi tải lên. Mỗi tệp tối đa 20 MiB. Máy chủ xóa tệp khi xử lý xong
hoặc hết hạn, tối đa 10 phút kể từ khi bắt đầu tải lên. Lần đầu dùng sau một thời gian nghỉ có thể mất
khoảng một phút để máy chủ khởi động.

> [!IMPORTANT]
> Cắt lề chỉ ẩn phần nằm ngoài khung. Để loại bỏ thông tin nhạy cảm, dùng **Che và xóa nội dung** và kiểm tra tệp xuất.
> Chữ ký chèn vào là hình ảnh. Chỉnh sửa PDF có thể làm mất hiệu lực chữ ký số có sẵn.

## Where are files processed?

Both sites process page reordering, image-to-PDF conversion and default compression locally.
Large files can exhaust browser memory.

Server tools ask before uploading and accept up to 20 MiB per file. The server deletes files on completion
or expiry, at most 10 minutes after upload starts. After an idle period, startup can take about a minute.

Cropping only hides content outside the page bounds. Use **Redact PDF** for sensitive information and
check the exported file. Inserted signatures are images. Editing can invalidate existing digital signatures.

[Danh sách công cụ · Tool matrix](docs/FEATURE_MATRIX.md) · [Bảo mật · Security](docs/SECURITY.md)

## Chạy trên máy · Local development

**Node.js 24+** · React, TypeScript, Vite

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị. Để dùng thêm công cụ máy chủ, chạy Docker Compose ở thư mục gốc
rồi khởi động lại Vite trong terminal khác với địa chỉ API.

Open the URL printed by Vite. For server tools, start Docker Compose at the repository root,
then restart Vite in a second terminal with the API origin set.

```sh
# Terminal 1
docker compose up --build
```

```sh
# Terminal 2 (Bash)
VITE_API_ORIGIN=http://localhost:8000 npm run dev
```

## Kiểm tra · Checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

| Thư mục · Directory | Tài liệu · Guide |
| --- | --- |
| [src/](src/) | [Kiến trúc ứng dụng · App architecture](docs/ARCHITECTURE.md) |
| [backend/](backend/) | [FastAPI](backend/README.md) · [HTTP API](docs/API.md) |
| [e2e/](e2e/) | [Kiểm thử trình duyệt và máy chủ · Browser and server tests](docs/TESTING.md) |
| [docs/](docs/) | [Triển khai · Deployment](docs/DEPLOYMENT.md) · [Thiết kế · Design system](docs/DESIGN_SYSTEM.md) |
