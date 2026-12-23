import { BookOpen } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "viewer",
  capabilities: [62],
  category: "utilities",
  execution: "local",
  title: { vi: "Xem PDF", en: "View PDF" },
  description: {
    vi: "Mở, tìm chữ, phóng to và in tài liệu",
    en: "Open, search, zoom and print a document",
  },
  aliases: {
    vi: ["đọc pdf", "mở pdf", "in pdf"],
    en: ["reader", "open", "print", "search"],
  },
  icon: BookOpen,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
