const messages = {
  "pdf-to-images.progress": "Đang lưu trang {page}/{total}",
  "pdf-to-images.no-webp": "Trình duyệt này không lưu được ảnh WebP. Hãy chọn JPG hoặc PNG.",
  "pdf-to-images.lower-resolution":
    "Trang {pages} quá lớn nên được lưu với độ phân giải thấp hơn mức đã chọn.",
  "pdf-to-images.extracting": "Đang lấy ảnh {image}/{total}",
  "pdf-to-images.no-images": "Tệp này không có ảnh nào để lấy. Bạn có thể lưu cả trang thành ảnh.",
  "pdf-to-images.only-inline-images":
    "Ảnh trong tệp này được ghi liền vào trang nên không lấy riêng được. Bạn có thể lưu cả trang thành ảnh.",
  "pdf-to-images.inline-images":
    "Trang {pages} có ảnh nhỏ được ghi liền vào trang. Các ảnh này không được lấy ra.",
  "pdf-to-images.image-reduced": "Một số ảnh quá lớn nên được lưu với kích thước nhỏ hơn.",
} as const;

export default messages;
