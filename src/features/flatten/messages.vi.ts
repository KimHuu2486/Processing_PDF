const messages = {
  "flatten.progress": "Đang xử lý trang {page} / {total}",
  "flatten.error.nothing-chosen": "Chọn làm phẳng ô điền, ghi chú hoặc cả hai.",
  "flatten.error.nothing-found": "Tệp này không có nội dung nào thuộc loại đã chọn để làm phẳng.",
  "flatten.error.xfa": "Biểu mẫu này dùng định dạng XFA mà ứng dụng không hỗ trợ. Hãy mở bằng Adobe Acrobat và in ra PDF thường.",
  "flatten.error.damaged-page": "Không đọc được nội dung trang {page} nên không làm phẳng được tệp.",
  "flatten.warning.undrawn-notes": "Một số ghi chú trên trang {pages} không lưu hình hiển thị nên được giữ nguyên.",
  "flatten.warning.undrawn-fields": "Một số ô điền trên trang {pages} có ký tự không hiển thị được nên có thể bị thiếu chữ. Hãy kiểm tra lại.",
  "flatten.warning.note-texts": "Nội dung trong cửa sổ ghi chú không hiện trên trang nên đã mất ở trang {pages}.",
  "flatten.warning.media": "Tệp đính kèm, âm thanh và video trên trang {pages} được giữ nguyên.",
  "flatten.warning.signature": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
} as const;

export default messages;
