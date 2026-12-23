const messages = {
  "page-layout.sheet-progress": "Đang xếp trang {current}/{total}",
  "page-layout.halves-progress": "Đang cắt trang {current}/{total}",
  "page-layout.error.settings": "Số trang mỗi tờ, khổ giấy, lề hoặc khoảng cách chưa hợp lệ.",
  "page-layout.error.no-pages": "Chọn ít nhất một trang để cắt đôi.",
  "page-layout.error.unreadable-page": "Không đọc được nội dung trang {page}.",
  "page-layout.warning.fields-flattened": "Ô điền biểu mẫu đã thành nội dung trang và không điền được nữa.",
  "page-layout.warning.fields-missing": "Một số ô điền không có hình hiển thị sẵn, nên nội dung của chúng không xuất hiện trong kết quả.",
  "page-layout.warning.links-removed": "Liên kết trong trang không còn bấm được.",
  "page-layout.warning.notes-removed": "Ghi chú không mở được nữa. Phần hiển thị trên trang vẫn còn.",
  "page-layout.warning.hidden-half": "Nửa trang bị cắt chỉ được ẩn đi và vẫn có thể lấy lại. Để xóa hẳn, dùng Che và xóa nội dung.",
} as const;

export default messages;
