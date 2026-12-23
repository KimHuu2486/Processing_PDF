import { FileImage } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "images-to-pdf",
  capabilities: [18, 25],
  category: "to-pdf",
  execution: "local",
  title: { vi: "Ảnh sang PDF", en: "Images to PDF" },
  shortTitle: { vi: "Ảnh sang PDF", en: "Images to PDF" },
  description: {
    vi: "Ghép nhiều ảnh JPG hoặc PNG vào một tài liệu PDF",
    en: "Combine JPG or PNG images into one PDF document",
  },
  aliases: {
    vi: ["jpg sang pdf", "png sang pdf", "hình ảnh sang pdf"],
    en: ["jpg to pdf", "png", "photo"],
  },
  icon: FileImage,
  accept: ["image/jpeg", "image/png", ".jpg", ".jpeg", ".png"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
