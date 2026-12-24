import { BrushCleaning } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "sanitize",
  capabilities: [54],
  category: "security",
  execution: "server",
  title: { vi: "Làm sạch tệp", en: "Sanitize PDF" },
  description: {
    vi: "Xóa mã nhúng, tệp đính kèm và dữ liệu ẩn",
    en: "Remove scripts, attachments and hidden data",
  },
  aliases: {
    vi: ["xóa dữ liệu ẩn", "xóa javascript"],
    en: ["clean", "hidden data", "javascript"],
  },
  icon: BrushCleaning,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
