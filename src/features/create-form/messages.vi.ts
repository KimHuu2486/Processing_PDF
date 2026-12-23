const messages = {
  "create-form.error.no-fields": "Thêm ít nhất một ô điền.",
  "create-form.error.name": "Đặt tên cho mọi ô điền. Tên dài tối đa {max} chữ và không có dấu chấm.",
  "create-form.error.duplicate": "Tên ô {name} đã được dùng. Hãy đặt tên khác.",
  "create-form.error.area": "Ô {name} quá nhỏ hoặc nằm ngoài trang.",
  "create-form.error.options": "Ô {name} cần các lựa chọn khác nhau và không để trống, ít nhất {min} lựa chọn.",
  "create-form.error.settings": "Cỡ chữ hoặc giới hạn độ dài của ô {name} không hợp lệ.",
  "create-form.error.value": "Giá trị ban đầu của ô {name} không hợp với loại ô, quá dài hoặc có ký tự không hiển thị được.",
  "create-form.error.xfa": "Biểu mẫu này dùng định dạng XFA mà ứng dụng không hỗ trợ. Hãy mở bằng Adobe Acrobat và in ra PDF thường.",
  "create-form.warning.signature-field": "Ô chữ ký chỉ là chỗ trống để ký số bằng ứng dụng khác. Công cụ này không tạo chữ ký.",
  "create-form.warning.signature": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
  "create-form.warning.xfa": "Đã bỏ phần XFA của biểu mẫu cũ để mọi ứng dụng hiện cùng các ô điền.",
} as const;

export default messages;
