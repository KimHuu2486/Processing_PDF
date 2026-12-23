const messages = {
  "redact.reading": "Đang đọc trang {page} / {total}",
  "redact.progress": "Đang xóa nội dung trên trang {page} / {total}",
  "redact.checking": "Đang kiểm tra kết quả: trang {page} / {total}",
  "redact.error.no-areas": "Đánh dấu ít nhất một vùng cần xóa.",
  "redact.error.area": "Vùng đánh dấu trên trang {page} không hợp lệ hoặc nằm ngoài trang.",
  "redact.error.settings": "Độ nét phải từ {min} đến {max} dpi.",
  "redact.error.check": "Không xác nhận được nội dung đã bị xóa hết nên không tạo tệp mới. Tệp gốc không bị thay đổi.",
  "redact.warning.images": "Trang {pages} đã thành ảnh: không còn chọn, tìm hay sao chép được chữ, và liên kết, ô điền trên trang cũng mất.",
  "redact.warning.linked-pages": "Trang {pages} cũng đã thành ảnh vì có chứa ngầm nội dung của trang bị che.",
  "redact.warning.repeated": "Nội dung vừa xóa vẫn còn hiện ở chỗ khác trên trang {pages}. Hãy đánh dấu cả những chỗ đó nếu cần.",
  "redact.warning.no-text": "Có vùng trên trang {pages} không chứa chữ đọc được, nên không dò được nội dung đó ở trang khác. Hãy tự kiểm tra.",
  "redact.warning.bookmarks": "Đã bỏ các dấu trang nhắc đến nội dung bị xóa.",
  "redact.warning.notes": "Đã bỏ các ghi chú hoặc liên kết nhắc đến nội dung bị xóa trên trang {pages}.",
  "redact.warning.links": "Liên kết đến trang đã thành ảnh, đặt trên trang {pages}, không còn dùng được.",
  "redact.warning.attachments": "Đã bỏ các tệp đính kèm vì chúng có thể chứa nội dung bị xóa.",
  "redact.warning.fields": "Ô điền trên trang {pages} đã thành nội dung trang, không sửa được nữa.",
  "redact.warning.undrawn-fields": "Một số ô điền trên trang {pages} không lưu hình hiển thị nên có thể đã mất. Hãy kiểm tra lại.",
  "redact.warning.file-name": "Tên tệp mới có chứa nội dung vừa xóa. Hãy đổi tên trước khi gửi.",
  "redact.warning.resolution": "Trang {pages} quá lớn nên ảnh có độ nét thấp hơn đã chọn.",
} as const;

export default messages;
