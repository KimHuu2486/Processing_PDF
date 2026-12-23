import { Wrench } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "repair",
  capabilities: [12],
  category: "optimize",
  execution: "server",
  title: { vi: "Sửa tệp lỗi", en: "Repair PDF" },
  description: {
    vi: "Khôi phục tệp PDF hỏng hoặc không mở được",
    en: "Recover a damaged PDF that will not open",
  },
  aliases: {
    vi: ["phục hồi pdf", "pdf bị hỏng", "không mở được"],
    en: ["fix", "recover", "corrupt", "damaged"],
  },
  icon: Wrench,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
