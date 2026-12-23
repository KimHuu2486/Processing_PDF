import { Contrast } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "page-colors",
  capabilities: [14, 68],
  category: "optimize",
  execution: "local",
  title: { vi: "Đổi màu trang", en: "Page colors" },
  description: {
    vi: "Chuyển trang sang thang xám hoặc đảo màu",
    en: "Turn pages to grayscale or invert colors",
  },
  aliases: {
    vi: ["trắng đen", "thang xám", "đảo màu", "âm bản", "hàng loạt"],
    en: ["grayscale", "black and white", "invert", "negative", "batch"],
  },
  icon: Contrast,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
