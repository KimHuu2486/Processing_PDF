const messages = {
  "page-size.resize-progress": "Đang đổi khổ trang {current}/{total}",
  "page-size.margins-progress": "Đang thêm lề cho trang {current}/{total}",
  "page-size.error.paper": "Khổ giấy phải từ 3 đến 14400 pt mỗi chiều.",
  "page-size.error.margins": "Lề phải từ 0 đến 1440 pt và có ít nhất một lề lớn hơn 0.",
  "page-size.error.no-pages": "Chọn ít nhất một trang.",
  "page-size.error.page-too-small": "Trang {page} quá nhỏ so với lề đã chọn. Hãy giảm lề hoặc cho phép trang lớn hơn.",
  "page-size.warning.cut-off": "Trang {pages}: nội dung lớn hơn khổ giấy mới nên một phần bị che. Phần này vẫn còn trong tệp.",
} as const;

export default messages;
