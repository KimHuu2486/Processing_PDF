const messages = {
  "merge.summary": "{files} tệp, {pages} trang, {size}",
  "merge.submit": "Gộp PDF",
  "merge.missing": "Thêm ít nhất một tệp nữa để gộp.",
  "merge.done": "Đã gộp {files} tệp",
  "merge.progress": "Đang gộp tệp {file} / {files}",
  "merge.error.too-few": "Cần ít nhất hai tệp PDF để gộp.",
  "merge.alternate-progress": "Đang trộn trang từ tệp {file}/{files}",
  "merge.order": "Cách ghép",
  "merge.order.sequential": "Nối tiếp",
  "merge.order.alternate": "Xen kẽ trang",
  "merge.alternate-help": "Lần lượt lấy một trang từ mỗi tệp. Khi một tệp hết trang, các tệp còn lại vẫn tiếp tục.",
  "merge.reverse": "Đọc từ trang cuối",
  "merge.reverse-help": "Chọn tệp chứa các mặt sau nếu máy quét lưu chúng theo thứ tự ngược.",
} as const;

export default messages;
