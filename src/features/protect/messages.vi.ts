const messages = {
  "protect.error.no-password": "Nhập mật khẩu để mở tệp, hoặc chọn quyền cần giới hạn và nhập mật khẩu chủ sở hữu.",
  "protect.error.owner-password": "Để giới hạn quyền, cần thêm mật khẩu chủ sở hữu khác với mật khẩu mở tệp.",
  "protect.error.password-characters": "Mật khẩu có ký tự mà nhiều ứng dụng không nhập được, chẳng hạn biểu tượng cảm xúc. Hãy dùng chữ, số và dấu câu.",
  "protect.error.password-direction": "Mật khẩu trộn chữ viết từ phải sang trái với chữ khác nên ứng dụng khác có thể không mở được. Hãy dùng một loại chữ.",
  "protect.error.password-length": "Mật khẩu quá dài. Giới hạn là {max} byte, khoảng 127 chữ không dấu.",
  "protect.error.permissions": "Lựa chọn quyền không hợp lệ.",
  "protect.warning.accents": "Mật khẩu có chữ có dấu hoặc ký tự đặc biệt. Một số ứng dụng hoặc bàn phím có thể không nhập đúng mật khẩu này.",
  "protect.warning.limits": "Một số ứng dụng có thể bỏ qua các giới hạn này.",
  "protect.warning.signature": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
  "protect.warning.archive": "Tệp gốc theo chuẩn lưu trữ PDF/A. Chuẩn này không cho phép mật khẩu nên tệp mới không còn theo chuẩn.",
} as const;

export default messages;
