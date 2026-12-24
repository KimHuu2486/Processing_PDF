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
    vi: "Ghép ảnh JPG, PNG, WebP, BMP hoặc SVG thành PDF",
    en: "Combine JPG, PNG, WebP, BMP or SVG images",
  },
  aliases: {
    vi: ["jpg sang pdf", "png sang pdf", "hình ảnh sang pdf", "webp sang pdf", "svg sang pdf"],
    en: ["jpg to pdf", "png", "webp", "bmp", "svg", "photo"],
  },
  icon: FileImage,
  accept: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/bmp",
    "image/svg+xml",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".bmp",
    ".svg",
  ],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
