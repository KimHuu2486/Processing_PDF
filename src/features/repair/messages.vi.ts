const messages = {
  "repair.submit": "Sửa tệp",
  "repair.done": "Đã sửa tệp",
  "repair.limit-partial": "Phần đã hỏng hẳn thì không lấy lại được. Hãy xem lại từng trang của tệp kết quả.",
  "repair.limit-undetected": "Lỗi nằm bên trong ảnh hoặc phông chữ có thể không được phát hiện.",
  "repair.no-damage": "Không tìm thấy lỗi trong tệp",
  "repair.lost-pages": "{count} trang có trong danh sách nhưng nội dung không còn trong tệp, nên không khôi phục được.",
  "repair.empty-pages": "Trang {pages} không có nội dung. Nội dung có thể đã mất.",
  "repair.damaged-pages": "Trang {pages} chỉ khôi phục được một phần.",
  "repair.damaged-parts": "{count} phần của tệp, như ảnh hoặc phông chữ, chỉ khôi phục được một phần.",
  "repair.order-rebuilt": "Danh sách trang bị hỏng nên đã được lập lại. Thứ tự trang có thể khác, mục lục và biểu mẫu bị mất, và trang từng bị xóa có thể hiện lại.",
} as const;

export default messages;
