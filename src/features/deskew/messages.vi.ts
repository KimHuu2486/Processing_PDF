const messages = {
  "deskew.submit": "Chỉnh thẳng trang",
  "deskew.done": "Đã chỉnh thẳng trang",
  "deskew.limit-range": "Trang nghiêng tới 10 độ được xoay lại dựa theo các dòng chữ. Trang ít chữ được giữ nguyên.",
  "deskew.limit-corners": "Góc trang nằm ngoài khung sau khi xoay sẽ bị cắt.",
  "deskew.done-count": "Đã chỉnh thẳng {count} trang",
  "deskew.unchanged": "Không có trang nào cần chỉnh",
  "deskew.unchanged-file": "Tệp kết quả giống hệt tệp gốc.",
  "deskew.turned": "Trang đã chỉnh: {pages}.",
  "deskew.unclear": "Không đo được độ nghiêng của trang {pages} nên các trang này được giữ nguyên.",
} as const;

export default messages;
