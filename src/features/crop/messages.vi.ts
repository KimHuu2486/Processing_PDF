const messages = {
  "crop.warning-title": "Crop không phải redaction.",
  "crop.warning": "Nội dung bên ngoài vùng nhìn chỉ bị ẩn bằng CropBox và vẫn có thể được khôi phục. Không dùng công cụ này để xóa dữ liệu nhạy cảm.",
  "crop.drop-title": "Chọn một file PDF để cắt lề",
  "crop.previous": "Trước",
  "crop.next": "Sau",
  "crop.frame": "Khung vùng PDF được giữ lại. Dùng phím mũi tên để di chuyển, giữ Shift để di chuyển nhanh.",
  "crop.corner": "Thay đổi góc {corner} của vùng cắt",
  "crop.margins": "Lề cần ẩn (%)",
  "crop.reset-frame": "Đặt lại khung",
  "crop.top": "Trên",
  "crop.right": "Phải",
  "crop.bottom": "Dưới",
  "crop.left": "Trái",
  "crop.scope": "Áp dụng khung này",
  "crop.scope-page": "Chỉ trang {page}",
  "crop.scope-all": "Tất cả {count} trang theo cùng tỷ lệ",
  "crop.submit": "Áp dụng CropBox",
  "crop.hint": "Vùng giữ lại tối thiểu 36 × 36 pt. Tỷ lệ lề được áp dụng theo hướng hiển thị của từng trang.",
  "crop.progress": "Đang cắt trang {current}/{total}",
  "crop.error.pages-too-small": "Vùng giữ lại phải có kích thước tối thiểu 36 × 36 pt. Các trang chưa đạt: {pages}.",
} as const;

export default messages;
