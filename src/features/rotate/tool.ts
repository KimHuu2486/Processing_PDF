import { RotateCw } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "rotate",
  capabilities: [6],
  category: "organize",
  execution: "local",
  title: { vi: "Xoay trang", en: "Rotate pages" },
  shortTitle: { vi: "Xoay trang", en: "Rotate" },
  description: { vi: "Xoay một, nhiều hoặc tất cả trang", en: "Turn one, several or all pages" },
  aliases: {
    vi: ["quay trang", "lật trang ngang dọc"],
    en: ["turn", "orientation", "landscape", "portrait"],
  },
  icon: RotateCw,
  accept: ["application/pdf", ".pdf"],
  load: () => import("./Tool"),
};

export default tool;
