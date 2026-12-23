const messages = {
  "flatten.what": "Nội dung cần cố định",
  "flatten.both": "Ô điền và ghi chú",
  "flatten.fields": "Chỉ ô điền",
  "flatten.annotations": "Chỉ ghi chú",
  "flatten.note": "Trong tệp mới sẽ không điền hay sửa các ô và ghi chú được nữa. Hãy giữ lại tệp gốc.",
  "flatten.submit": "Cố định nội dung",
  "flatten.done": "Đã cố định nội dung",

  "flatten.progress": "Đang xử lý trang {page} / {total}",
  "flatten.error.nothing-chosen": "Chọn ô điền, ghi chú hoặc cả hai.",
  "flatten.error.nothing-found": "Tệp này không có ô điền hay ghi chú thuộc loại đã chọn.",
  "flatten.error.xfa": "Biểu mẫu này thuộc loại chỉ mở được bằng Adobe Acrobat. Hãy mở tệp ở đó và in ra một tệp PDF thường.",
  "flatten.error.damaged-page": "Không đọc được nội dung trang {page} nên không xử lý được tệp.",
  "flatten.warning.undrawn-notes": "Một số ghi chú trên trang {pages} không lưu hình hiển thị nên được giữ nguyên.",
  "flatten.warning.undrawn-fields": "Một số ô điền trên trang {pages} có ký tự không hiển thị được nên có thể bị thiếu chữ. Hãy kiểm tra lại.",
  "flatten.warning.note-texts": "Nội dung trong cửa sổ ghi chú không hiện trên trang nên đã mất ở trang {pages}.",
  "flatten.warning.media": "Tệp đính kèm, âm thanh và video trên trang {pages} được giữ nguyên.",
  "flatten.warning.signature": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
} as const;

export default messages;
