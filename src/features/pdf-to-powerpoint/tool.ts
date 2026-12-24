import { Presentation } from "lucide-react";

import type { ToolManifest } from "../../platform/tool";

const tool: ToolManifest = {
  id: "pdf-to-powerpoint",
  capabilities: [32],
  category: "from-pdf",
  execution: "local",
  title: { vi: "PDF sang PowerPoint", en: "PDF to PowerPoint" },
  description: {
    vi: "Đặt mỗi trang thành ảnh trên một slide",
    en: "Place each page as an image on its own slide",
  },
  aliases: {
    vi: ["pdf sang pptx", "pdf sang slide", "trình chiếu", "hàng loạt"],
    en: ["pptx", "slides", "presentation", "batch"],
  },
  icon: Presentation,
  accept: ["application/pdf", ".pdf"],
  multiple: true,
  load: () => import("./Tool"),
};

export default tool;
