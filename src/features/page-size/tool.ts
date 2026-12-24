import { Scaling } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "page-size",
  capabilities: [42, 44],
  category: "edit",
  execution: "local",
  title: { vi: "Khổ giấy và lề", en: "Page size and margins" },
  description: {
    vi: "Đổi sang A4, Letter hoặc thêm lề trống",
    en: "Change to A4 or Letter, or add margins",
  },
  aliases: {
    vi: ["đổi khổ giấy", "a4", "thêm lề", "phóng to thu nhỏ", "hàng loạt"],
    en: ["resize", "a4", "letter", "scale", "margins", "batch"],
  },
  icon: Scaling,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
