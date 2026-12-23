const messages = {
  "compress.submit": "Giảm dung lượng",
  "compress.done": "Giảm từ {before} xuống {after}, bớt {saving}",
  "compress.unchanged": "Không giảm thêm được",
  "compress.level": "Mức giảm",
  "compress.level.lossless": "Giữ nguyên chất lượng",
  "compress.level.light": "Nhẹ",
  "compress.level.balanced": "Vừa",
  "compress.level.strong": "Mạnh",
  "compress.help.lossless": "Ảnh không đổi, dung lượng thường chỉ giảm ít.",
  "compress.help.light": "Ảnh gần như không đổi, vẫn in đẹp.",
  "compress.help.balanced": "Ảnh rõ khi xem trên màn hình và khi in thường.",
  "compress.help.strong": "Tệp nhẹ nhất, ảnh mờ đi khi phóng to.",
  "compress.help": "Chữ và hình vẽ luôn giữ độ nét. Tệp chủ yếu là chữ giảm được ít.",
  "compress.reading": "Đang đọc tệp",
  "compress.images": "Đang giảm dung lượng ảnh {image}/{total}",
  "compress.packing": "Đang nén dữ liệu",
  "compress.not-smaller": "Tệp này đã được nén tốt. Bản gốc được giữ nguyên.",
  "compress.signature-invalid": "Tệp có chữ ký số. Chữ ký không còn hợp lệ trong tệp mới.",
} as const;

export default messages;
