const messages = {
  "split.start": "Từ trang",
  "split.end": "Đến trang",
  "split.submit": "Tách PDF",
  "split.done": "Đã tách {count} trang",
  "split.progress": "Đang tách trang {page}, trang cuối là {end}",
  "split.files-progress": "Đang tạo tệp {file}/{files}",
  "split.error.no-ranges": "Nhập ít nhất một khoảng trang.",
  "split.error.every": "Số trang của mỗi tệp phải là số nguyên từ 1 trở lên.",
  "split.error.no-even-pages": "Tệp chỉ có một trang nên không có trang chẵn.",
} as const;

export default messages;
