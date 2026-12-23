const messages = {
  "split.notice": "Số trang bắt đầu từ 1 và bao gồm cả trang đầu lẫn trang cuối.",
  "split.drop-title": "Chọn một file PDF",
  "split.start": "Trang bắt đầu",
  "split.end": "Trang kết thúc",
  "split.submit": "Tách khoảng trang",
  "split.progress": "Đang trích trang {page}/{end}",
  "split.files-progress": "Đang tạo tệp {file}/{files}",
  "split.error.no-ranges": "Nhập ít nhất một khoảng trang.",
  "split.error.every": "Số trang của mỗi tệp phải là số nguyên từ 1 trở lên.",
  "split.error.no-even-pages": "Tệp chỉ có một trang nên không có trang chẵn.",
} as const;

export default messages;
