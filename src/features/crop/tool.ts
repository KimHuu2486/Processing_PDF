import { Crop } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "crop",
  capabilities: [41],
  category: "edit",
  execution: "local",
  title: { vi: "Cắt lề PDF", en: "Crop PDF" },
  shortTitle: { vi: "Cắt lề", en: "Crop" },
  description: {
    vi: "Chọn vùng hiển thị của một hoặc nhiều trang",
    en: "Choose the visible area of one or more pages",
  },
  aliases: {
    vi: ["cắt viền", "xén trang", "bỏ lề"],
    en: ["trim", "cut margins"],
  },
  icon: Crop,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
