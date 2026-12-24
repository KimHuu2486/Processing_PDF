const messages = {
  "split.submit": "Tách PDF",
  "split.method": "Cách tách",
  "split.method.ranges": "Theo khoảng",
  "split.method.single": "Từng trang",
  "split.method.every": "Đều nhau",
  "split.method.parity": "Chẵn và lẻ",
  "split.ranges": "Khoảng trang",
  "split.ranges-help": "Mỗi khoảng thành một tệp. Ngăn cách bằng dấu phẩy, ví dụ 1-3, 4, 5-.",
  "split.every": "Số trang mỗi tệp",
  "split.parity": "Trang cần lấy",
  "split.parity.both": "Cả hai",
  "split.parity.odd": "Trang lẻ",
  "split.parity.even": "Trang chẵn",
  "split.count": "Kết quả: {count} tệp.",
  "split.done": "Đã tách thành {count} tệp",
  "split.files-progress": "Đang tạo tệp {file}/{files}",
  "split.error.no-ranges": "Nhập ít nhất một khoảng trang.",
  "split.error.every": "Số trang của mỗi tệp phải là số nguyên từ 1 trở lên.",
  "split.error.no-even-pages": "Tệp chỉ có một trang nên không có trang chẵn.",
} as const;

export default messages;
