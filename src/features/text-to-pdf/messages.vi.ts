const messages = {
  "text-to-pdf.progress": "Đang viết trang {page}",
  "text-to-pdf.empty": "Tệp không có chữ. Hãy chọn tệp khác.",
  "text-to-pdf.not-text": "Đây không phải tệp văn bản. Hãy chọn tệp TXT hoặc Markdown.",
  "text-to-pdf.encoding-guessed":
    "Tệp không dùng bảng mã Unicode nên một số chữ có thể sai. Nếu thấy chữ sai, hãy lưu lại tệp ở dạng UTF-8 rồi thử lại.",
  "text-to-pdf.missing-characters": "Phông chữ không có các ký tự này nên chúng không hiển thị đúng: {characters}",
  "text-to-pdf.images-skipped": "Ảnh không được đưa vào. Chữ mô tả ảnh được giữ lại.",
  "text-to-pdf.html-skipped": "Các thẻ HTML trong tệp đã bị bỏ qua.",
} as const;

export default messages;
