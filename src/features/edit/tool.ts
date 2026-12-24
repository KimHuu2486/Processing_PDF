import { SquarePen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "edit",
  capabilities: [37, 46],
  category: "edit",
  execution: "local",
  title: { vi: "Sửa PDF", en: "Edit PDF" },
  description: {
    vi: "Thêm chữ, ảnh, hình và liên kết vào trang",
    en: "Add text, images, shapes and links to pages",
  },
  aliases: {
    vi: ["chèn chữ", "chèn ảnh", "viết lên pdf", "liên kết", "thay chữ", "mũi tên", "che bằng màu"],
    en: ["add text", "add image", "hyperlink", "link", "replace text", "arrow", "whiteout"],
  },
  icon: SquarePen,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
