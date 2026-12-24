import { Info } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "metadata",
  capabilities: [17, 47, 64],
  category: "edit",
  execution: "local",
  title: { vi: "Thông tin tài liệu", en: "Document details" },
  description: {
    vi: "Xem, sửa hoặc xóa tiêu đề, tác giả, từ khóa",
    en: "View, edit or remove title, author and keywords",
  },
  aliases: {
    vi: ["siêu dữ liệu", "tác giả", "tiêu đề", "xóa thông tin"],
    en: ["metadata", "properties", "author", "title", "info"],
  },
  icon: Info,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
