const messages = {
  "pdf-to-images.submit.pages": "Lưu thành ảnh",
  "pdf-to-images.submit.embedded": "Lấy ảnh",
  "pdf-to-images.done.pages": "Đã lưu {count} ảnh",
  "pdf-to-images.done.embedded": "Đã lấy {count} ảnh",
  "pdf-to-images.mode": "Nội dung cần lấy",
  "pdf-to-images.mode.pages": "Từng trang",
  "pdf-to-images.mode.embedded": "Ảnh có trong tệp",
  "pdf-to-images.format": "Loại ảnh",
  "pdf-to-images.format.jpg": "JPG",
  "pdf-to-images.format.png": "PNG",
  "pdf-to-images.format.webp": "WebP",
  "pdf-to-images.help.jpg": "Tệp nhỏ, mở được ở mọi nơi. Hợp với trang có ảnh chụp.",
  "pdf-to-images.help.png": "Chữ và nét vẽ sắc nhất, tệp lớn hơn.",
  "pdf-to-images.help.webp": "Tệp nhỏ nhất, nhưng một số ứng dụng cũ không mở được.",
  "pdf-to-images.help.embedded": "Lấy các ảnh được chèn trong tệp, giữ nguyên bản gốc khi có thể. Ảnh trùng nhau chỉ lấy một lần. Hình vẽ bằng nét và chữ không phải là ảnh nên không được lấy.",
  "pdf-to-images.resolution": "Độ phân giải",
  "pdf-to-images.resolution.screen": "Xem trên màn hình ({dpi} dpi)",
  "pdf-to-images.resolution.standard": "Thông thường ({dpi} dpi)",
  "pdf-to-images.resolution.print": "Để in ({dpi} dpi)",
  "pdf-to-images.quality": "Chất lượng ảnh",
  "pdf-to-images.quality.small": "Tệp nhỏ",
  "pdf-to-images.quality.standard": "Thông thường",
  "pdf-to-images.quality.best": "Cao nhất",
  "pdf-to-images.progress": "Đang lưu trang {page}/{total}",
  "pdf-to-images.no-webp": "Trình duyệt này không lưu được ảnh WebP. Hãy chọn JPG hoặc PNG.",
  "pdf-to-images.lower-resolution":
    "Trang {pages} quá lớn nên được lưu với độ phân giải thấp hơn mức đã chọn.",
  "pdf-to-images.extracting": "Đang lấy ảnh {image}/{total}",
  "pdf-to-images.no-images": "Tệp này không có ảnh nào để lấy. Bạn có thể lưu cả trang thành ảnh.",
  "pdf-to-images.only-inline-images":
    "Ảnh trong tệp này được ghi liền vào trang nên không lấy riêng được. Bạn có thể lưu cả trang thành ảnh.",
  "pdf-to-images.inline-images":
    "Trang {pages} có ảnh nhỏ được ghi liền vào trang. Các ảnh này không được lấy ra.",
  "pdf-to-images.image-reduced": "Một số ảnh quá lớn nên được lưu với kích thước nhỏ hơn.",
} as const;

export default messages;
