const messages = {
  "page-colors.submit": "Đổi màu trang",
  "page-colors.done": "Đã đổi màu {count} trang",
  "page-colors.mode": "Kiểu màu",
  "page-colors.mode.grayscale": "Thang xám",
  "page-colors.mode.invert": "Đảo màu",
  "page-colors.grayscale-notice":
    "Trang hiển thị và in ra ở thang xám, chữ vẫn chọn được. Màu gốc vẫn còn bên trong tệp nên dung lượng không giảm. Ghi chú và ô biểu mẫu giữ màu cũ.",
  "page-colors.invert-notice": "Mọi màu trên trang đều bị đảo, kể cả ảnh. Chữ vẫn chọn được. Ghi chú và ô biểu mẫu giữ màu cũ.",
  "page-colors.grayscale-progress": "Đang chuyển trang {page}/{total} sang thang xám",
  "page-colors.invert-progress": "Đang đảo màu trang {page}/{total}",
  "page-colors.annotations-kept": "Trang {pages}: ghi chú và ô biểu mẫu vẫn giữ màu cũ.",
  "page-colors.signature-invalid": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
} as const;

export default messages;
